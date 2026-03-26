import type { StateCreator } from 'zustand';
import type { CanvasDocument, CurveOnTrack, Panel } from '../../canvas/models';
import {
    CANVAS_LAYOUT_TEMPLATES,
    type CanvasLayoutTemplateId,
    type CurveSelector,
    type PanelTemplateDefinition,
} from '../../canvas/layoutTemplates';
import { fetchBackend, fetchBackendJson } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    createEmptyCanvasDocument,
    createEmptyPanel,
    DEFAULT_DEPTH_TRACK_WIDTH,
    DEFAULT_TRACK_WIDTH,
    GENERIC_CURVE_COLOR,
    initStoreRefs,
    lastPersistedSnapshots,
    nextDefaultCanvasName,
    normalizeCanvasDocument,
    persistCanvasDocument,
    persistedCanvasIds,
    saveFlashTimers,
    saveInFlight,
    saveTimers,
    scheduleCanvasSave,
    updateCanvasDocument,
    withUpdatedTimestamp,
} from './canvasHelpers';

interface AutoLayoutTrackResponse {
    curve_id: string;
    curve_name: string;
    unit: string;
    color_hex: string;
    scale_min: number | null;
    scale_max: number | null;
    scale_type: 'linear' | 'log';
    scale_reversed: boolean;
    track_width: number;
}

interface AutoLayoutPanelResponse {
    panel_name: string;
    tracks: AutoLayoutTrackResponse[];
}

interface AutoLayoutResponse {
    well_id: string;
    panels: AutoLayoutPanelResponse[];
}

interface WellDepthRangeResponse {
    depth_from: number;
    depth_to: number;
}

interface CanvasApiResponse {
    canvas_id: string;
    name: string;
    canvas_json: CanvasDocument;
}

interface CurveTemplateMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    quantity_type?: string | null;
    display_defaults?: {
        color_hex?: string;
        scale_min?: number | null;
        scale_max?: number | null;
        scale_type?: 'linear' | 'log';
        scale_reversed?: boolean;
        track_width?: number;
        palette?: string[];
    };
}

const matchCurveSelector = (curve: CurveTemplateMetadata, selector: CurveSelector): boolean => {
    const mnemonic = curve.curve_name.trim().toUpperCase();
    const quantityType = (curve.quantity_type ?? '').trim().toLowerCase();
    const hasMnemonicMatch = selector.mnemonics?.some((candidate) => candidate.toUpperCase() === mnemonic) ?? false;
    const hasQuantityMatch = selector.quantityTypes?.some((candidate) => candidate.toLowerCase() === quantityType) ?? false;
    return hasMnemonicMatch || hasQuantityMatch;
};

const pickCurveForSelector = (
    curves: CurveTemplateMetadata[],
    selector: CurveSelector,
    usedCurveIds: Set<string>,
): CurveTemplateMetadata | null => {
    const mnemonicMatches = curves.filter((curve) =>
        !usedCurveIds.has(curve.curve_id)
        && (selector.mnemonics?.some((candidate) => candidate.toUpperCase() === curve.curve_name.trim().toUpperCase()) ?? false),
    );
    if (mnemonicMatches.length > 0) {
        return mnemonicMatches[0];
    }

    const quantityMatches = curves.filter((curve) =>
        !usedCurveIds.has(curve.curve_id)
        && (selector.quantityTypes?.some((candidate) => candidate.toLowerCase() === (curve.quantity_type ?? '').trim().toLowerCase()) ?? false),
    );
    if (quantityMatches.length > 0) {
        return quantityMatches[0];
    }

    const fallbackMatches = curves.filter((curve) => !usedCurveIds.has(curve.curve_id) && matchCurveSelector(curve, selector));
    return fallbackMatches[0] ?? null;
};

const pickTrackColor = (
    curve: CurveTemplateMetadata,
    existingColors: Set<string>,
): string => {
    const palette = curve.display_defaults?.palette ?? [];
    for (const paletteColor of palette) {
        if (!existingColors.has(paletteColor.toUpperCase())) {
            return paletteColor;
        }
    }

    const primaryColor = curve.display_defaults?.color_hex;
    if (primaryColor) {
        return primaryColor;
    }

    return GENERIC_CURVE_COLOR;
};

const buildAutoLayoutCanvas = (
    wellId: string,
    wellName: string,
    autoLayout: AutoLayoutResponse,
    depthRange: WellDepthRangeResponse,
    existingCanvas?: CanvasDocument,
): CanvasDocument => {
    const timestamp = new Date().toISOString();
    const masterViewport = {
        depthFrom: depthRange.depth_from,
        depthTo: depthRange.depth_to,
    };

    return {
        canvasId: existingCanvas?.canvasId ?? crypto.randomUUID(),
        name: `${wellName} - Auto Layout`,
        panels: autoLayout.panels.map((panel) => ({
            panelId: crypto.randomUUID(),
            name: panel.panel_name,
            depthTrack: { width: DEFAULT_DEPTH_TRACK_WIDTH },
            viewport: { ...masterViewport },
            linkedToMaster: true,
            tracks: panel.tracks.length > 0
                ? [{
                    trackId: crypto.randomUUID(),
                    width: Math.max(panel.tracks[0].track_width * 60, 120),
                    label: panel.panel_name,
                    headerTemplate: panel.tracks.length > 2 ? 'compact' : 'classic',
                    grid: { vertical: 'major', horizontal: true } as const,
                    curves: panel.tracks.map((curve) => ({
                        instanceId: crypto.randomUUID(),
                        curveId: curve.curve_id,
                        curveName: curve.curve_name,
                        wellId,
                        wellName,
                        color: curve.color_hex,
                        lineWidth: Math.max(1, Math.min(3, curve.track_width)) as 1 | 2 | 3,
                        opacity: 1,
                        scaleMin: curve.scale_min ?? 0,
                        scaleMax: curve.scale_max ?? 1,
                        scaleType: curve.scale_type,
                        scaleReversed: curve.scale_reversed,
                        visible: true,
                        unit: curve.unit,
                    })),
                }]
                : [],
        })),
        masterViewport,
        createdAt: existingCanvas?.createdAt ?? timestamp,
        updatedAt: timestamp,
    };
};

const buildTemplateCanvas = (
    templateId: CanvasLayoutTemplateId,
    wellId: string,
    wellName: string,
    panels: PanelTemplateDefinition[],
    curves: CurveTemplateMetadata[],
    depthRange: WellDepthRangeResponse,
): CanvasDocument => {
    const template = CANVAS_LAYOUT_TEMPLATES[templateId];
    const timestamp = new Date().toISOString();
    const viewport = {
        depthFrom: depthRange.depth_from,
        depthTo: depthRange.depth_to,
    };
    const usedCurveIds = new Set<string>();

    const canvasPanels: Panel[] = panels.map((panel) => {
        const panelTracks = panel.tracks.map((trackTemplate) => {
            const trackCurves: CurveOnTrack[] = [];
            const trackUsedColors = new Set<string>();
            let trackWidthUnits = 3;

            trackTemplate.selectors.forEach((selector) => {
                const selectedCurve = pickCurveForSelector(curves, selector, usedCurveIds);
                if (!selectedCurve) {
                    return;
                }

                usedCurveIds.add(selectedCurve.curve_id);
                const chosenColor = pickTrackColor(selectedCurve, trackUsedColors);
                trackUsedColors.add(chosenColor.toUpperCase());
                const defaults = selectedCurve.display_defaults;
                trackWidthUnits = Math.max(trackWidthUnits, defaults?.track_width ?? 3);

                trackCurves.push({
                    instanceId: crypto.randomUUID(),
                    curveId: selectedCurve.curve_id,
                    curveName: selectedCurve.curve_name,
                    wellId,
                    wellName,
                    color: chosenColor,
                    lineWidth: 2,
                    opacity: 1,
                    scaleMin: defaults?.scale_min ?? 0,
                    scaleMax: defaults?.scale_max ?? 1,
                    scaleType: defaults?.scale_type ?? 'linear',
                    scaleReversed: defaults?.scale_reversed ?? false,
                    visible: true,
                    unit: selectedCurve.unit,
                });
            });

            return {
                trackId: crypto.randomUUID(),
                width: Math.max(trackWidthUnits * 60, DEFAULT_TRACK_WIDTH),
                label: trackTemplate.label,
                headerTemplate: trackTemplate.headerTemplate ?? (trackCurves.length > 2 ? 'compact' : 'classic'),
                grid: { vertical: 'major', horizontal: true } as const,
                curves: trackCurves,
            };
        }).filter((track) => track.curves.length > 0);

        return {
            panelId: crypto.randomUUID(),
            name: panel.name,
            depthTrack: { width: DEFAULT_DEPTH_TRACK_WIDTH },
            tracks: panelTracks,
            viewport: { ...viewport },
            linkedToMaster: true,
        };
    }).filter((panel) => panel.tracks.length > 0);

    const safePanels = canvasPanels.length > 0 ? canvasPanels : [createEmptyPanel('Panel 1')];

    return {
        canvasId: crypto.randomUUID(),
        name: `${wellName} - ${template.label}`,
        panels: safePanels,
        masterViewport: viewport,
        createdAt: timestamp,
        updatedAt: timestamp,
    };
};

export type DocumentSlice = Pick<
    CanvasState,
    | 'canvases'
    | 'saveStatusByCanvasId'
    | 'createCanvas'
    | 'createCanvasFromTemplate'
    | 'deleteCanvas'
    | 'renameCanvas'
    | 'reorderCanvases'
    | 'loadCanvasesFromDB'
    | 'saveCanvasesToDB'
    | 'openWellCanvasForWell'
    | 'resetCanvasState'
>;

export const createDocumentSlice: StateCreator<CanvasState, [], [], DocumentSlice> = (set, get) => {
    // Capture store-level set/get so that persist helpers can access the full store
    initStoreRefs(set, get);

    return {
        canvases: [],
        saveStatusByCanvasId: {},

        createCanvas: (name) => {
            const canvas = createEmptyCanvasDocument(name);
            set((state) => ({
                canvases: [...state.canvases, canvas],
                activeCanvasId: canvas.canvasId,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
            }));
            scheduleCanvasSave(canvas.canvasId, get);
            return canvas.canvasId;
        },

        createCanvasFromTemplate: async (templateId, wellId, wellName) => {
            const template = CANVAS_LAYOUT_TEMPLATES[templateId];
            if (!template) {
                throw new Error('Unknown canvas template');
            }

            if (templateId === 'empty') {
                return get().createCanvas(nextDefaultCanvasName(get().canvases));
            }

            if (!wellId || !wellName) {
                throw new Error('Open a well before using this template');
            }

            if (templateId === 'auto_layout') {
                return get().openWellCanvasForWell(wellId, wellName);
            }

            const [curves, depthRange] = await Promise.all([
                fetchBackendJson<CurveTemplateMetadata[]>(`/curves?well_id=${wellId}`),
                fetchBackendJson<WellDepthRangeResponse>(`/wells/${wellId}/depth-range`),
            ]);

            const canvas = buildTemplateCanvas(
                templateId,
                wellId,
                wellName,
                template.panels,
                curves,
                depthRange,
            );

            set((state) => ({
                canvases: [...state.canvases, canvas],
                activeCanvasId: canvas.canvasId,
                activeWellId: wellId,
                activeWellName: wellName,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
                isPropertiesPanelOpen: false,
            }));

            await persistCanvasDocument(canvas.canvasId, get);
            return canvas.canvasId;
        },

        deleteCanvas: (canvasId) => {
            const saveTimer = saveTimers.get(canvasId);
            if (saveTimer) {
                window.clearTimeout(saveTimer);
                saveTimers.delete(canvasId);
            }
            const flashTimer = saveFlashTimers.get(canvasId);
            if (flashTimer) {
                window.clearTimeout(flashTimer);
                saveFlashTimers.delete(canvasId);
            }

            const nextCanvases = get().canvases.filter((canvas) => canvas.canvasId !== canvasId);
            set({
                canvases: nextCanvases,
                activeCanvasId: nextCanvases[0]?.canvasId ?? null,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
                isPropertiesPanelOpen: false,
            });

            void (async () => {
                try {
                    await fetchBackend(`/canvases/${canvasId}`, { method: 'DELETE' });
                    persistedCanvasIds.delete(canvasId);
                    lastPersistedSnapshots.delete(canvasId);
                } catch (error) {
                    console.warn('Failed to delete Well Canvas');
                }
            })();
        },

        renameCanvas: (canvasId, name) => {
            set((state) => ({
                canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                    ...canvas,
                    name,
                })),
            }));
            scheduleCanvasSave(canvasId, get);
        },

        reorderCanvases: (sourceIndex, targetIndex) => {
            const canvases = [...get().canvases];
            const [movedCanvas] = canvases.splice(sourceIndex, 1);
            canvases.splice(targetIndex, 0, movedCanvas);
            set({ canvases });
        },

        loadCanvasesFromDB: async () => {
            const canvases = await fetchBackendJson<CanvasApiResponse[]>('/canvases');
            persistedCanvasIds.clear();
            lastPersistedSnapshots.clear();
            canvases.forEach((canvas) => persistedCanvasIds.add(canvas.canvas_id));
            canvases.forEach((canvas) => {
                lastPersistedSnapshots.set(
                    canvas.canvas_id,
                    JSON.stringify({ name: canvas.canvas_json.name, canvas_json: canvas.canvas_json }),
                );
            });

            const nextCanvases = canvases.map((canvas) => normalizeCanvasDocument(canvas.canvas_json, canvas.name));
            set({
                canvases: nextCanvases,
                activeCanvasId: nextCanvases[0]?.canvasId ?? null,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
                inspectorItem: null,
                isPropertiesPanelOpen: false,
            });

            if (nextCanvases.length === 0) {
                const { activeWellId, activeWellName } = get();
                if (activeWellId && activeWellName) {
                    await get().openWellCanvasForWell(activeWellId, activeWellName);
                    return;
                }

                const defaultCanvasId = get().createCanvas(nextDefaultCanvasName([]));
                await persistCanvasDocument(defaultCanvasId, get);
                return;
            }
        },

        saveCanvasesToDB: async () => {
            await Promise.all(get().canvases.map((canvas) => persistCanvasDocument(canvas.canvasId, get)));
        },

        openWellCanvasForWell: async (wellId, wellName) => {
            const existingCanvas = get().canvases.find((canvas) =>
                canvas.panels.some((panel) =>
                    panel.tracks.some((track) =>
                        track.curves.some((curve) => curve.wellId === wellId),
                    ),
                ),
            );

            set({ activeWellId: wellId, activeWellName: wellName });

            if (existingCanvas) {
                set({ activeCanvasId: existingCanvas.canvasId });
                return existingCanvas.canvasId;
            }

            const [autoLayout, depthRange] = await Promise.all([
                fetchBackendJson<AutoLayoutResponse>(`/wells/${wellId}/auto-layout`),
                fetchBackendJson<WellDepthRangeResponse>(`/wells/${wellId}/depth-range`),
            ]);
            const blankCanvas = get().canvases.find((canvas) =>
                canvas.panels.every((panel) => panel.tracks.every((track) => track.curves.length === 0)),
            );
            const canvas = buildAutoLayoutCanvas(wellId, wellName, autoLayout, depthRange, blankCanvas);

            set((state) => ({
                canvases: blankCanvas
                    ? updateCanvasDocument(state.canvases, blankCanvas.canvasId, () => canvas)
                    : [...state.canvases, canvas],
                activeCanvasId: canvas.canvasId,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                isPropertiesPanelOpen: false,
            }));

            await persistCanvasDocument(canvas.canvasId, get);
            return canvas.canvasId;
        },

        resetCanvasState: () => {
            saveTimers.forEach((timerId) => window.clearTimeout(timerId));
            saveTimers.clear();
            saveFlashTimers.forEach((timerId) => window.clearTimeout(timerId));
            saveFlashTimers.clear();
            persistedCanvasIds.clear();
            lastPersistedSnapshots.clear();
            saveInFlight.clear();

            set({
                canvases: [],
                activeCanvasId: null,
                activeWellId: null,
                activeWellName: null,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
                inspectorItem: null,
                cursorDepth: null,
                linkedSelection: {
                    sourceCanvasId: null,
                    depthFrom: null,
                    depthTo: null,
                    curveInstanceIds: [],
                    updatedAt: null,
                },
                isPropertiesPanelOpen: false,
                crosshairEnabled: true,
                saveStatusByCanvasId: {},
            });
        },
    };
};

import { create } from 'zustand';
import type { CanvasDocument, CurveOnTrack, Panel, PanelViewport, Track, TrackType } from '../canvas/models';
import {
    CANVAS_LAYOUT_TEMPLATES,
    type CanvasLayoutTemplateId,
    type CurveSelector,
    type PanelTemplateDefinition,
} from '../canvas/layoutTemplates';
import { fetchBackend, fetchBackendJson } from '../lib/backendClient';

export interface ViewportState {
    depthFrom: number;
    depthTo: number;
    pixelsPerUnit: number;
}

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

interface ProjectCurveInspector {
    curveId: string;
    curveName: string;
    unit: string;
    wellId: string;
    wellName: string;
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
    minValue?: number | null;
    maxValue?: number | null;
    meanValue?: number | null;
    statsLoading?: boolean;
    category?: string;
}

interface ProjectDatasetInspector {
    datasetId: string;
    datasetName: string;
    wellId: string;
    wellName: string;
    curveCount: number;
}

interface ProjectWellInspector {
    wellId: string;
    wellName: string;
    datasetCount: number;
    curveCount: number;
    unitSystem?: 'ft' | 'm';
}

type InspectorItem =
    | { type: 'projectCurve'; curve: ProjectCurveInspector }
    | { type: 'projectDataset'; dataset: ProjectDatasetInspector }
    | { type: 'projectWell'; well: ProjectWellInspector }
    | null;

interface LinkedSelectionState {
    sourceCanvasId: string | null;
    depthFrom: number | null;
    depthTo: number | null;
    curveInstanceIds: string[];
    updatedAt: string | null;
}

interface CanvasStore {
    canvases: CanvasDocument[];
    activeCanvasId: string | null;
    activeWellId: string | null;
    activeWellName: string | null;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    selectedCurveSubItem: 'curve' | 'shading' | null;
    inspectorItem: InspectorItem;
    cursorDepth: number | null;
    isPropertiesPanelOpen: boolean;
    crosshairEnabled: boolean;
    linkedSelection: LinkedSelectionState;
    saveStatusByCanvasId: Record<string, 'saving' | 'saved' | null>;
    createCanvas: (name: string) => string;
    createCanvasFromTemplate: (templateId: CanvasLayoutTemplateId, wellId?: string, wellName?: string) => Promise<string>;
    deleteCanvas: (canvasId: string) => void;
    renameCanvas: (canvasId: string, name: string) => void;
    reorderCanvases: (sourceIndex: number, targetIndex: number) => void;
    setActiveCanvas: (canvasId: string) => void;
    setActiveWell: (wellId: string | null, wellName: string | null) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number, type?: TrackType) => string | null;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    reorderTrack: (canvasId: string, panelId: string, sourceIndex: number, targetIndex: number) => void;
    addCurveToTrack: (
        canvasId: string,
        panelId: string,
        trackId: string,
        curve: Omit<CurveOnTrack, 'instanceId'>,
    ) => void;
    removeCurveFromTrack: (
        canvasId: string,
        panelId: string,
        trackId: string,
        instanceId: string,
    ) => void;
    reorderCurveOnTrack: (
        canvasId: string,
        panelId: string,
        trackId: string,
        instanceId: string,
        direction: number,
    ) => void;
    applyCurveFill: (
        context: { panelId: string; track: Track; curve: CurveOnTrack },
        fillType: string,
    ) => void;
    updateCurveProperties: (
        canvasId: string,
        panelId: string,
        trackId: string,
        instanceId: string,
        updates: Partial<CurveOnTrack>,
    ) => void;
    updateTrackProperties: (
        canvasId: string,
        panelId: string,
        trackId: string,
        updates: Partial<Track>,
    ) => void;
    updatePanelViewport: (
        canvasId: string,
        panelId: string,
        viewport: PanelViewport,
    ) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    selectCurve: (instanceId: string | null, subItem?: 'curve' | 'shading' | null, additive?: boolean) => void;
    selectTrack: (trackId: string | null) => void;
    inspectProjectCurve: (curve: ProjectCurveInspector) => void;
    inspectProjectDataset: (dataset: ProjectDatasetInspector) => void;
    inspectProjectWell: (well: ProjectWellInspector) => void;
    clearInspector: () => void;
    setCursorDepth: (depth: number | null) => void;
    setCrosshairEnabled: (enabled: boolean) => void;
    toggleCrosshair: () => void;
    setLinkedSelection: (selection: Omit<LinkedSelectionState, 'updatedAt'>) => void;
    clearLinkedSelection: () => void;
    openPropertiesPanel: () => void;
    closePropertiesPanel: () => void;
    togglePropertiesPanel: () => void;
    resetCanvasState: () => void;
    saveCanvasesToDB: () => Promise<void>;
    loadCanvasesFromDB: () => Promise<void>;
    openWellCanvasForWell: (wellId: string, wellName: string) => Promise<string>;
}

const SAVE_DEBOUNCE_MS = 2000;
const DEFAULT_DEPTH_TRACK_WIDTH = 80;
const DEFAULT_TRACK_WIDTH = 180;
const GENERIC_CURVE_COLOR = '#6B7280';
const saveTimers = new Map<string, number>();
const persistedCanvasIds = new Set<string>();
const saveFlashTimers = new Map<string, number>();
const lastPersistedSnapshots = new Map<string, string>();
const saveInFlight = new Map<string, Promise<void>>();

const createEmptyPanel = (name = 'Panel 1'): Panel => ({
    panelId: crypto.randomUUID(),
    name,
    depthTrack: { width: DEFAULT_DEPTH_TRACK_WIDTH },
    tracks: [],
    viewport: {
        depthFrom: 0,
        depthTo: 1000,
    },
    linkedToMaster: true,
});

const createEmptyLinkedSelection = (): LinkedSelectionState => ({
    sourceCanvasId: null,
    depthFrom: null,
    depthTo: null,
    curveInstanceIds: [],
    updatedAt: null,
});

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

const normalizeCanvasDocument = (canvas: CanvasDocument, fallbackName?: string): CanvasDocument => {
    const masterViewport = {
        depthFrom: canvas.masterViewport?.depthFrom ?? 0,
        depthTo: canvas.masterViewport?.depthTo ?? 1000,
    };

    const panels = Array.isArray(canvas.panels) && canvas.panels.length > 0
        ? canvas.panels.map((panel, index) => ({
            panelId: panel.panelId ?? crypto.randomUUID(),
            name: panel.name ?? `Panel ${index + 1}`,
            depthTrack: { width: panel.depthTrack?.width ?? DEFAULT_DEPTH_TRACK_WIDTH },
            tracks: Array.isArray(panel.tracks)
                ? panel.tracks.map((track) => ({
                    ...track,
                    grid: track.grid ?? { vertical: 'major', horizontal: true },
                    headerTemplate: track.headerTemplate ?? 'classic',
                }))
                : [],
            viewport: panel.viewport ?? masterViewport,
            linkedToMaster: panel.linkedToMaster ?? true,
        }))
        : [createEmptyPanel()];

    return {
        ...canvas,
        name: canvas.name || fallbackName || 'Well Canvas',
        panels,
        masterViewport,
    };
};

const createEmptyCanvasDocument = (name: string): CanvasDocument => {
    const timestamp = new Date().toISOString();

    return {
        canvasId: crypto.randomUUID(),
        name,
        panels: [createEmptyPanel()],
        masterViewport: {
            depthFrom: 0,
            depthTo: 1000,
        },
        createdAt: timestamp,
        updatedAt: timestamp,
    };
};

const nextDefaultCanvasName = (canvases: CanvasDocument[]): string => {
    const existingIndexes = canvases
        .map((canvas) => {
            const match = canvas.name.match(/^Well Canvas (\d+)$/);
            return match ? Number.parseInt(match[1], 10) : 0;
        })
        .filter((value) => value > 0);

    const nextIndex = existingIndexes.length > 0 ? Math.max(...existingIndexes) + 1 : 1;
    return `Well Canvas ${nextIndex}`;
};

const updateCanvasDocument = (
    canvases: CanvasDocument[],
    canvasId: string,
    updater: (canvas: CanvasDocument) => CanvasDocument,
): CanvasDocument[] => {
    return canvases.map((canvas) => canvas.canvasId === canvasId ? updater(canvas) : canvas);
};

const withUpdatedTimestamp = (canvas: CanvasDocument): CanvasDocument => ({
    ...canvas,
    updatedAt: new Date().toISOString(),
});

const scheduleCanvasSave = (canvasId: string, getStore: () => CanvasStore) => {
    const existingTimer = saveTimers.get(canvasId);
    if (existingTimer) {
        window.clearTimeout(existingTimer);
    }

    const timerId = window.setTimeout(() => {
        void persistCanvasDocument(canvasId, getStore);
    }, SAVE_DEBOUNCE_MS);

    saveTimers.set(canvasId, timerId);
};

const setSavedFlash = (canvasId: string, setStore: (partial: Partial<CanvasStore>) => void) => {
    const existingFlashTimer = saveFlashTimers.get(canvasId);
    if (existingFlashTimer) {
        window.clearTimeout(existingFlashTimer);
    }

    setStore({
        saveStatusByCanvasId: {
            ...useCanvasStore.getState().saveStatusByCanvasId,
            [canvasId]: 'saved',
        },
    });

    const flashTimerId = window.setTimeout(() => {
        const nextStatus = { ...useCanvasStore.getState().saveStatusByCanvasId };
        nextStatus[canvasId] = null;
        setStore({ saveStatusByCanvasId: nextStatus });
    }, 1200);

    saveFlashTimers.set(canvasId, flashTimerId);
};

const persistCanvasDocument = async (canvasId: string, getStore: () => CanvasStore) => {
    const store = getStore();
    const canvas = store.canvases.find((item) => item.canvasId === canvasId);

    if (!canvas) {
        return;
    }

    const snapshot = JSON.stringify({
        name: canvas.name,
        canvas_json: canvas,
    });
    if (persistedCanvasIds.has(canvasId) && lastPersistedSnapshots.get(canvasId) === snapshot) {
        return;
    }

    const inFlight = saveInFlight.get(canvasId);
    if (inFlight) {
        return inFlight;
    }

    useCanvasStore.setState((state) => ({
        saveStatusByCanvasId: {
            ...state.saveStatusByCanvasId,
            [canvasId]: 'saving',
        },
    }));

    const request = (async () => {
        const payload = {
            canvas_id: canvas.canvasId,
            name: canvas.name,
            canvas_json: canvas,
        };

        try {
            const savedCanvas = await fetchBackendJson<CanvasApiResponse>(
                `/canvases${persistedCanvasIds.has(canvasId) ? `/${canvasId}` : ''}`,
                {
                    method: persistedCanvasIds.has(canvasId) ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(
                        persistedCanvasIds.has(canvasId)
                            ? { name: canvas.name, canvas_json: canvas }
                            : payload,
                    ),
                },
            );
            persistedCanvasIds.add(canvasId);
            lastPersistedSnapshots.set(canvasId, snapshot);

            useCanvasStore.setState((state) => ({
                canvases: updateCanvasDocument(state.canvases, canvasId, () => savedCanvas.canvas_json),
            }));
            setSavedFlash(canvasId, (partial) => useCanvasStore.setState(partial));
        } catch (error) {
            useCanvasStore.setState((state) => ({
                saveStatusByCanvasId: {
                    ...state.saveStatusByCanvasId,
                    [canvasId]: null,
                },
            }));
        } finally {
            saveInFlight.delete(canvasId);
        }
    })();

    saveInFlight.set(canvasId, request);
    return request;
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
        const panelTracks: Track[] = panel.tracks.map((trackTemplate) => {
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

export const useCanvasStore = create<CanvasStore>((set, get) => ({
    canvases: [],
    activeCanvasId: null,
    activeWellId: null,
    activeWellName: null,
    selectedTrackId: null,
    selectedCurveInstanceId: null,
    selectedCurveInstanceIds: [],
    selectedCurveSubItem: null,
    inspectorItem: null,
    cursorDepth: null,
    isPropertiesPanelOpen: false,
    crosshairEnabled: true,
    linkedSelection: createEmptyLinkedSelection(),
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

    setActiveCanvas: (canvasId) => {
        set({
            activeCanvasId: canvasId,
            selectedTrackId: null,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            isPropertiesPanelOpen: false,
        });
    },

    setActiveWell: (wellId, wellName) => {
        set({ activeWellId: wellId, activeWellName: wellName });
    },

    addTrack: (canvasId, panelId, insertIndex, type = 'curve') => {
        const track: Track = {
            trackId: crypto.randomUUID(),
            width: type === 'depth' ? 60 : DEFAULT_TRACK_WIDTH,
            curves: [],
            grid: { vertical: 'major', horizontal: true },
            headerTemplate: 'classic',
            trackType: type,
        };
        let didInsert = false;
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => {
                    if (panel.panelId !== panelId) {
                        return panel;
                    }
                    didInsert = true;
                    const clampedIndex = insertIndex === undefined
                        ? panel.tracks.length
                        : Math.max(0, Math.min(insertIndex, panel.tracks.length));
                    return {
                        ...panel,
                        tracks: [
                            ...panel.tracks.slice(0, clampedIndex),
                            track,
                            ...panel.tracks.slice(clampedIndex),
                        ],
                    };
                }),
            })),
            selectedTrackId: didInsert ? track.trackId : state.selectedTrackId,
            isPropertiesPanelOpen: didInsert ? true : state.isPropertiesPanelOpen,
        }));

        if (!didInsert) {
            return null;
        }
        scheduleCanvasSave(canvasId, get);
        return track.trackId;
    },

    removeTrack: (canvasId, panelId, trackId) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.filter((track) => track.trackId !== trackId) }
                    : panel),
            })),
            selectedTrackId: state.selectedTrackId === trackId ? null : state.selectedTrackId,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            isPropertiesPanelOpen: false,
        }));
        scheduleCanvasSave(canvasId, get);
    },

    reorderTrack: (canvasId, panelId, sourceIndex, targetIndex) => {
        if (sourceIndex === targetIndex) {
            return;
        }

        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => {
                    if (panel.panelId !== panelId) {
                        return panel;
                    }
                    const nextTracks = [...panel.tracks];
                    if (
                        sourceIndex < 0
                        || sourceIndex >= nextTracks.length
                        || targetIndex < 0
                        || targetIndex >= nextTracks.length
                    ) {
                        return panel;
                    }
                    const [moved] = nextTracks.splice(sourceIndex, 1);
                    nextTracks.splice(targetIndex, 0, moved);
                    return { ...panel, tracks: nextTracks };
                }),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    reorderCurveOnTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string, direction: number) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => {
                            if (track.trackId !== trackId) return track;
                            const nextCurves = [...track.curves];
                            const sourceIndex = nextCurves.findIndex((c) => c.instanceId === instanceId);
                            if (sourceIndex === -1) return track;
                            const targetIndex = sourceIndex + direction;
                            if (targetIndex < 0 || targetIndex >= nextCurves.length) return track;
                            const [moved] = nextCurves.splice(sourceIndex, 1);
                            nextCurves.splice(targetIndex, 0, moved);
                            return { ...track, curves: nextCurves };
                        }),
                    }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    applyCurveFill: (context, fillType) => {
        const { activeCanvasId } = get();
        if (!activeCanvasId) return;
        get().updateCurveProperties(activeCanvasId, context.panelId, context.track.trackId, context.curve.instanceId, {
            fill: fillType === 'none' ? undefined : { mode: fillType as any },
        });
    },

    updatePrimaryViewport: (depthFrom, depthTo) => {
        const { activeCanvasId } = get();
        if (!activeCanvasId) return;
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, activeCanvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                masterViewport: { depthFrom, depthTo },
                panels: canvas.panels.map((panel) => 
                    panel.linkedToMaster ? { ...panel, viewport: { depthFrom, depthTo } } : panel
                ),
            })),
        }));
        scheduleCanvasSave(activeCanvasId, get);
    },

    addCurveToTrack: (canvasId, panelId, trackId, curve) => {
        const curveWithInstance: CurveOnTrack = {
            ...curve,
            instanceId: crypto.randomUUID(),
        };

        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? { ...track, curves: [...track.curves, curveWithInstance] }
                            : track),
                    }
                    : panel),
            })),
            selectedTrackId: trackId,
            selectedCurveInstanceId: curveWithInstance.instanceId,
            selectedCurveInstanceIds: [curveWithInstance.instanceId],
            isPropertiesPanelOpen: true,
        }));
        scheduleCanvasSave(canvasId, get);
    },

    removeCurveFromTrack: (canvasId, panelId, trackId, instanceId) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? { ...track, curves: track.curves.filter((curve) => curve.instanceId !== instanceId) }
                            : track),
                    }
                    : panel),
            })),
            selectedCurveInstanceId: state.selectedCurveInstanceId === instanceId ? null : state.selectedCurveInstanceId,
            selectedCurveInstanceIds: state.selectedCurveInstanceIds.filter((id) => id !== instanceId),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updateCurveProperties: (canvasId, panelId, trackId, instanceId, updates) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? {
                                ...track,
                                curves: track.curves.map((curve) => curve.instanceId === instanceId
                                    ? { ...curve, ...updates }
                                    : curve),
                            }
                            : track),
                    }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updateTrackProperties: (canvasId, panelId, trackId, updates) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? { ...track, ...updates }
                            : track),
                    }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updatePanelViewport: (canvasId, panelId, viewport) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                masterViewport: viewport,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, viewport }
                    : (panel.linkedToMaster ? { ...panel, viewport } : panel)),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    selectCurve: (instanceId: string | null, subItem: 'curve' | 'shading' | null = null, additive = false) => {
        set((state) => {
            if (!instanceId) {
                return {
                    selectedCurveInstanceId: null,
                    selectedCurveInstanceIds: [],
                    selectedCurveSubItem: null,
                    inspectorItem: state.inspectorItem,
                    isPropertiesPanelOpen: state.selectedTrackId !== null,
                };
            }

            if (additive) {
                const nextIds = state.selectedCurveInstanceIds.includes(instanceId)
                    ? state.selectedCurveInstanceIds.filter((id) => id !== instanceId)
                    : [...state.selectedCurveInstanceIds, instanceId];
                const trimmed = nextIds.slice(-2);
                return {
                    selectedCurveInstanceId: instanceId,
                    selectedCurveInstanceIds: trimmed.length > 0 ? trimmed : [instanceId],
                    selectedCurveSubItem: subItem,
                    inspectorItem: null,
                    isPropertiesPanelOpen: true,
                };
            }

            return {
                selectedCurveInstanceId: instanceId,
                selectedCurveInstanceIds: [instanceId],
                selectedCurveSubItem: subItem,
                inspectorItem: null,
                isPropertiesPanelOpen: true,
            };
        });
    },

    selectTrack: (trackId) => {
        set({
            selectedTrackId: trackId,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            inspectorItem: trackId ? null : get().inspectorItem,
            isPropertiesPanelOpen: trackId !== null,
        });
    },

    inspectProjectCurve: (curve) => {
        set({
            inspectorItem: { type: 'projectCurve', curve },
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            selectedTrackId: null,
            isPropertiesPanelOpen: true,
        });
    },

    inspectProjectDataset: (dataset) => {
        set({
            inspectorItem: { type: 'projectDataset', dataset },
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            selectedTrackId: null,
            isPropertiesPanelOpen: true,
        });
    },

    inspectProjectWell: (well) => {
        set({
            inspectorItem: { type: 'projectWell', well },
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            selectedTrackId: null,
            isPropertiesPanelOpen: true,
        });
    },

    clearInspector: () => {
        set({ inspectorItem: null });
    },

    setCursorDepth: (depth) => {
        set({ cursorDepth: depth });
    },

    setCrosshairEnabled: (enabled) => {
        set({ crosshairEnabled: enabled });
    },

    toggleCrosshair: () => {
        set((state) => ({ crosshairEnabled: !state.crosshairEnabled }));
    },

    setLinkedSelection: (selection) => {
        set({
            linkedSelection: {
                ...selection,
                updatedAt: new Date().toISOString(),
            },
        });
    },

    clearLinkedSelection: () => {
        set({ linkedSelection: createEmptyLinkedSelection() });
    },

    openPropertiesPanel: () => {
        set({ isPropertiesPanelOpen: true });
    },

    closePropertiesPanel: () => {
        set({ isPropertiesPanelOpen: false });
    },

    togglePropertiesPanel: () => {
        set((state) => ({ isPropertiesPanelOpen: !state.isPropertiesPanelOpen }));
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
            linkedSelection: createEmptyLinkedSelection(),
            isPropertiesPanelOpen: false,
            crosshairEnabled: true,
            saveStatusByCanvasId: {},
        });
    },

    saveCanvasesToDB: async () => {
        await Promise.all(get().canvases.map((canvas) => persistCanvasDocument(canvas.canvasId, get)));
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
}));

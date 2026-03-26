import type { StateCreator } from 'zustand';
import { fetchBackendJson } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    lastPersistedSnapshots,
    nextDefaultCanvasName,
    normalizeCanvasDocument,
    persistCanvasDocument,
    persistedCanvasIds,
    saveFlashTimers,
    saveInFlight,
    saveTimers,
    updateCanvasDocument,
} from './canvasHelpers';
import {
    buildAutoLayoutCanvas,
    type AutoLayoutResponse,
    type WellDepthRangeResponse,
} from './canvasTemplateSlice';

interface CanvasApiResponse {
    canvas_id: string;
    name: string;
    canvas_json: import('../../features/canvas-engine/models').CanvasDocument;
}

export type PersistenceSlice = Pick<
    CanvasState,
    | 'loadCanvasesFromDB'
    | 'saveCanvasesToDB'
    | 'openWellCanvasForWell'
    | 'resetCanvasState'
>;

export const createPersistenceSlice: StateCreator<CanvasState, [], [], PersistenceSlice> = (set, get) => ({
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
});

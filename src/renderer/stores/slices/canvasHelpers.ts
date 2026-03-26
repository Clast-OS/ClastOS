import type { CanvasDocument, Panel } from '../../features/canvas-engine/models';
import { fetchBackendJson } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';

export const DEFAULT_DEPTH_TRACK_WIDTH = 80;
export const DEFAULT_TRACK_WIDTH = 180;
export const GENERIC_CURVE_COLOR = '#6B7280';
export const SAVE_DEBOUNCE_MS = 2000;

export const saveTimers = new Map<string, number>();
export const persistedCanvasIds = new Set<string>();
export const saveFlashTimers = new Map<string, number>();
export const lastPersistedSnapshots = new Map<string, string>();
export const saveInFlight = new Map<string, Promise<void>>();

// Store-level set/get, captured by the document slice on creation.
// All slices that need persistence share these references.
type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;
type GetState = () => CanvasState;

let _storeSet: SetState;
let _storeGet: GetState;

export const initStoreRefs = (set: SetState, get: GetState) => {
    _storeSet = set;
    _storeGet = get;
};

export const createEmptyPanel = (name = 'Panel 1'): Panel => ({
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

export const updateCanvasDocument = (
    canvases: CanvasDocument[],
    canvasId: string,
    updater: (canvas: CanvasDocument) => CanvasDocument,
): CanvasDocument[] => {
    return canvases.map((canvas) => canvas.canvasId === canvasId ? updater(canvas) : canvas);
};

export const withUpdatedTimestamp = (canvas: CanvasDocument): CanvasDocument => ({
    ...canvas,
    updatedAt: new Date().toISOString(),
});

export const createEmptyCanvasDocument = (name: string): CanvasDocument => {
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

export const nextDefaultCanvasName = (canvases: CanvasDocument[]): string => {
    const existingIndexes = canvases
        .map((canvas) => {
            const match = canvas.name.match(/^Well Canvas (\d+)$/);
            return match ? Number.parseInt(match[1], 10) : 0;
        })
        .filter((value) => value > 0);

    const nextIndex = existingIndexes.length > 0 ? Math.max(...existingIndexes) + 1 : 1;
    return `Well Canvas ${nextIndex}`;
};

export const normalizeCanvasDocument = (canvas: CanvasDocument, fallbackName?: string): CanvasDocument => {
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

interface CanvasApiResponse {
    canvas_id: string;
    name: string;
    canvas_json: CanvasDocument;
}

const setSavedFlash = (canvasId: string) => {
    const existingFlashTimer = saveFlashTimers.get(canvasId);
    if (existingFlashTimer) {
        window.clearTimeout(existingFlashTimer);
    }

    _storeSet({
        saveStatusByCanvasId: {
            ..._storeGet().saveStatusByCanvasId,
            [canvasId]: 'saved',
        },
    });

    const flashTimerId = window.setTimeout(() => {
        const nextStatus = { ..._storeGet().saveStatusByCanvasId };
        nextStatus[canvasId] = null;
        _storeSet({ saveStatusByCanvasId: nextStatus });
    }, 1200);

    saveFlashTimers.set(canvasId, flashTimerId);
};

export const persistCanvasDocument = async (canvasId: string, getStore: GetState) => {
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

    _storeSet((state) => ({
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

            _storeSet((state) => ({
                canvases: updateCanvasDocument(state.canvases, canvasId, () => savedCanvas.canvas_json),
            }));
            setSavedFlash(canvasId);
        } catch (error) {
            _storeSet((state) => ({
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

export const scheduleCanvasSave = (canvasId: string, get: GetState) => {
    const existingTimer = saveTimers.get(canvasId);
    if (existingTimer) {
        window.clearTimeout(existingTimer);
    }

    const timerId = window.setTimeout(() => {
        void persistCanvasDocument(canvasId, get);
    }, SAVE_DEBOUNCE_MS);

    saveTimers.set(canvasId, timerId);
};

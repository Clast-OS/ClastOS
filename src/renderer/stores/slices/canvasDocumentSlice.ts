import type { StateCreator } from 'zustand';
import { fetchBackend } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    createEmptyCanvasDocument,
    initStoreRefs,
    lastPersistedSnapshots,
    persistedCanvasIds,
    saveFlashTimers,
    saveTimers,
    scheduleCanvasSave,
    updateCanvasDocument,
    withUpdatedTimestamp,
} from './canvasHelpers';

export type DocumentSlice = Pick<
    CanvasState,
    | 'canvases'
    | 'saveStatusByCanvasId'
    | 'createCanvas'
    | 'deleteCanvas'
    | 'renameCanvas'
    | 'reorderCanvases'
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
    };
};

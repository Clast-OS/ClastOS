import { fetchBackend } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    lastPersistedSnapshots,
    persistedCanvasIds,
    saveFlashTimers,
    saveTimers,
    updateCanvasDocument,
    withUpdatedTimestamp,
} from './canvasHelpers';

type GetState = () => CanvasState;
type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;

export function createDeleteCanvas(get: GetState, set: SetState) {
    return (canvasId: string) => {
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
            } catch {
                console.warn('Failed to delete Well Canvas');
            }
        })();
    };
}

export function createRenameCanvas(set: SetState) {
    return (canvasId: string, name: string) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                name,
            })),
        }));
    };
}

export function createReorderCanvases(get: GetState, set: SetState) {
    return (sourceIndex: number, targetIndex: number) => {
        const canvases = [...get().canvases];
        const [movedCanvas] = canvases.splice(sourceIndex, 1);
        canvases.splice(targetIndex, 0, movedCanvas);
        set({ canvases });
    };
}

import { fetchBackend } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    lastPersistedSnapshots,
    persistedCanvasIds,
    updateCanvasDocument,
    withUpdatedTimestamp,
} from './canvasHelpers';

type GetState = () => CanvasState;
type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;

export function createDeleteCanvas(get: GetState, set: SetState) {
    return (canvasId: string) => {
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

export function createSetWellSeparatorWidth(set: SetState) {
    return (canvasId: string, width: number) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                wellSeparatorWidth: Math.max(8, Math.round(width)),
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

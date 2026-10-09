import type { CanvasState } from './canvasStore.types';
import { syncVisibleWellCanvasInstance } from '../syncVisibleWellCanvasInstance';

type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;

export function createSetActiveCanvas(set: SetState, get: () => CanvasState) {
    return (canvasId: string | null) => {
        set({
            activeCanvasId: canvasId,
            selectedTrackId: null,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            isPropertiesPanelOpen: false,
        });
        syncVisibleWellCanvasInstance(
            canvasId,
            get().canvases.map((canvas) => canvas.canvasId),
        );
    };
}

export function createSetActiveWell(set: SetState) {
    return (wellId: string | null, wellName: string | null) => {
        set({ activeWellId: wellId, activeWellName: wellName });
    };
}

export function createSelectTrack(set: SetState, get: () => CanvasState) {
    return (trackId: string | null) => {
        set({
            selectedTrackId: trackId,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            inspectorItem: trackId ? null : get().inspectorItem,
            isPropertiesPanelOpen: trackId !== null,
        });
    };
}

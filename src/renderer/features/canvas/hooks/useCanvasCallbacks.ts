export type { CanvasContextMenuState } from './useCanvasCallbacksTrack';
export type { TrackLayoutContext, UseCanvasCallbacksParams } from './useCanvasCallbacksTypes';
import { useCanvasCallbacksTrack } from './useCanvasCallbacksTrack';
import { useCanvasCallbacksCurve } from './useCanvasCallbacksCurve';
import type { UseCanvasCallbacksParams } from './useCanvasCallbacksTypes';

export function useCanvasCallbacks(params: UseCanvasCallbacksParams) {
    const {
        activeCanvas, activeCanvasId, activeDepthRange,
        primaryWellId, primaryWellName, nextCanvasName,
        selectedTrackContext, surfaceRef, scrollRef, engineRef,
        jumpDepthDraft, createCanvas, createCanvasFromTemplate,
        setActiveCanvas, bindCanvasToView, reorderTrack, updatePrimaryViewport,
        setError, setCanvasContextMenu, setIsJumpDepthOpen, setJumpDepthDraft,
    } = params;

    const { handleCanvasContextMenu, clearCanvasContextMenu, moveSelectedTrack: moveTrackRaw } =
        useCanvasCallbacksTrack({
            surfaceRef, scrollRef, engineRef, activeCanvas, activeCanvasId,
            reorderTrack, setCanvasContextMenu,
        });

    const { handleCreateCanvas, submitJumpToDepth } = useCanvasCallbacksCurve({
        activeCanvas, primaryWellId, primaryWellName, nextCanvasName,
        jumpDepthDraft, activeDepthRange, createCanvas, createCanvasFromTemplate,
        setActiveCanvas, bindCanvasToView, updatePrimaryViewport, setError,
        setJumpDepthDraft, setIsJumpDepthOpen,
    });

    const moveSelectedTrack = (direction: -1 | 1) => {
        const ctx = selectedTrackContext
            ? { panelId: selectedTrackContext.panelId, index: selectedTrackContext.index }
            : null;
        moveTrackRaw(ctx, direction);
    };

    return {
        handleCreateCanvas, handleCanvasContextMenu, clearCanvasContextMenu,
        moveSelectedTrack, submitJumpToDepth,
    };
}

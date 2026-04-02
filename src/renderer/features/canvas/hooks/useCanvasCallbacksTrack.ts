import type React from 'react';
import type { CanvasDocument } from '../../canvas-engine/models';
import type { CurveDropTarget } from '../../canvas-engine/CanvasEngine';

export interface CanvasContextMenuState {
    x: number;
    y: number;
    localX: number;
    dropTarget: CurveDropTarget | null;
}

interface UseCanvasCallbacksTrackParams {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    engineRef: React.MutableRefObject<import('../../canvas-engine/CanvasEngine').CanvasEngine | null>;
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    reorderTrack: (canvasId: string, panelId: string, fromIndex: number, toIndex: number) => void;
    setCanvasContextMenu: (value: CanvasContextMenuState | null) => void;
}

export function useCanvasCallbacksTrack(params: UseCanvasCallbacksTrackParams) {
    const {
        surfaceRef,
        scrollRef,
        engineRef,
        activeCanvas,
        activeCanvasId,
        reorderTrack,
        setCanvasContextMenu,
    } = params;

    const handleCanvasContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
        event.preventDefault();
        const isRightClick = event.button === 2 || event.buttons === 2;
        if (!isRightClick || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const surfaceRect = surfaceRef.current?.getBoundingClientRect();
        const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
        const localX = surfaceRect
            ? event.clientX - surfaceRect.left + scrollLeft
            : event.clientX;
        const dropTarget =
            engineRef.current?.getDropTargetAtX(localX) ?? null;
        setCanvasContextMenu({ x: event.clientX, y: event.clientY, localX, dropTarget });
    };

    const clearCanvasContextMenu = () => setCanvasContextMenu(null);

    const moveSelectedTrack = (
        context: { panelId: string; index: number } | null,
        direction: -1 | 1,
    ) => {
        if (!activeCanvas || !activeCanvasId || !context) return;
        const targetIndex = context.index + direction;
        const panel = activeCanvas.panels.find((p) => p.panelId === context.panelId);
        const panelTrackCount = panel ? panel.tracks.length : 0;
        if (targetIndex < 0 || targetIndex >= panelTrackCount) return;
        reorderTrack(activeCanvasId, context.panelId, context.index, targetIndex);
    };

    return { handleCanvasContextMenu, clearCanvasContextMenu, moveSelectedTrack };
}

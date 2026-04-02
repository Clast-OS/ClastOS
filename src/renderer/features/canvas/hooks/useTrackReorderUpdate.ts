import type { CurveOnTrack } from '../../canvas-engine/models';

interface TrackLayoutItem {
    panelId: string;
    trackId: string;
    x: number;
    width: number;
}

interface CanvasLike {
    canvasId: string;
    panels: Array<{
        panelId: string;
        tracks: Array<{ trackId: string; curves: CurveOnTrack[] }>;
    }>;
}

interface DragState {
    panelId: string;
    trackId: string;
    startIndex: number;
    startX: number;
    hasMoved: boolean;
}

export function handleTrackDragUpdate(
    event: MouseEvent,
    dragState: DragState,
    activeCanvas: CanvasLike | null,
    activeCanvasId: string | null,
    trackLayoutItems: TrackLayoutItem[],
    surfaceRef: React.RefObject<HTMLDivElement | null>,
    scrollRef: React.RefObject<HTMLDivElement | null>,
    reorderTrack: (canvasId: string, panelId: string, fromIndex: number, toIndex: number) => void,
): DragState | null {
    if (!activeCanvas || !activeCanvasId) return dragState;

    if (!dragState.hasMoved && Math.abs(event.clientX - dragState.startX) < 6) {
        return dragState;
    }
    dragState.hasMoved = true;

    const panel = activeCanvas.panels.find((item) => item.panelId === dragState.panelId);
    if (!panel) return dragState;

    const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
    const surfaceRect = surfaceRef.current?.getBoundingClientRect();
    const localX = surfaceRect
        ? event.clientX - surfaceRect.left + scrollLeft
        : event.clientX;
    const panelTracks = trackLayoutItems.filter(
        (item) => item.panelId === dragState.panelId,
    );

    if (panelTracks.length === 0) return dragState;

    let targetIndex = panelTracks.length - 1;
    for (let index = 0; index < panelTracks.length; index += 1) {
        const midpoint = panelTracks[index].x + panelTracks[index].width / 2;
        if (localX < midpoint) {
            targetIndex = index;
            break;
        }
    }

    const currentIndex = panel.tracks.findIndex(
        (item) => item.trackId === dragState.trackId,
    );
    if (currentIndex >= 0 && targetIndex !== currentIndex) {
        reorderTrack(activeCanvasId, dragState.panelId, currentIndex, targetIndex);
    }

    return dragState;
}

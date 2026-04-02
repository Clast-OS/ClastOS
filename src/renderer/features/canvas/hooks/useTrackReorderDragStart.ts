import type { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT } from '../../canvas-engine/DepthTrack';

interface CanvasLike {
    canvasId: string;
    panels: Array<{
        panelId: string;
        tracks: Array<{ trackId: string; curves: CurveOnTrack[] }>;
    }>;
}

interface DragStartResult {
    panelId: string;
    trackId: string;
    startIndex: number;
    startX: number;
}

export function handleTrackDragStart(
    event: PointerEvent,
    engineRef: React.RefObject<CanvasEngine | null>,
    scrollRef: React.RefObject<HTMLDivElement | null>,
    activeCanvas: CanvasLike | null,
): DragStartResult | null {
    if (event.button !== 0) return null;
    if (!event.ctrlKey && !event.metaKey) return null;
    if (!activeCanvas) return null;

    const view = engineRef.current?.getView();
    if (!view) return null;

    const rect = view.getBoundingClientRect();
    const localX = event.clientX - rect.left + (scrollRef.current?.scrollLeft ?? 0);
    const localY = event.clientY - rect.top;

    if (localY > HEADER_HEIGHT || localX < DEPTH_TRACK_WIDTH) return null;

    const track = engineRef.current?.getTrackAtX(localX);
    if (!track) return null;

    const owningPanel = activeCanvas.panels.find((panel) =>
        panel.tracks.some((item) => item.trackId === track.trackId),
    );
    const startIndex =
        owningPanel?.tracks.findIndex((item) => item.trackId === track.trackId) ?? -1;
    if (!owningPanel || startIndex < 0) return null;

    return {
        panelId: owningPanel.panelId,
        trackId: track.trackId,
        startIndex,
        startX: event.clientX,
    };
}

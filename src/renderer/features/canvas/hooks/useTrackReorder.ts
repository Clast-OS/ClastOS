import { useState, useRef, useEffect } from 'react';
import type { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT } from '../../canvas-engine/DepthTrack';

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

interface UseTrackReorderParams {
    engineRef: React.RefObject<CanvasEngine | null>;
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    activeCanvas: CanvasLike | null;
    activeCanvasId: string | null;
    trackLayoutItems: TrackLayoutItem[];
    reorderTrack: (canvasId: string, panelId: string, fromIndex: number, toIndex: number) => void;
}

export function useTrackReorder(params: UseTrackReorderParams) {
    const {
        engineRef,
        surfaceRef,
        scrollRef,
        activeCanvas,
        activeCanvasId,
        trackLayoutItems,
        reorderTrack,
    } = params;

    const [isDraggingTrack, setIsDraggingTrack] = useState(false);
    const trackDragRef = useRef<{ panelId: string; trackId: string; startIndex: number; startX: number; hasMoved: boolean } | null>(null);

    useEffect(() => {
        const view = engineRef.current?.getView();
        if (!view) {
            return;
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (event.button !== 0) {
                return;
            }
            if (!event.ctrlKey && !event.metaKey) {
                return;
            }
            if (!activeCanvas) {
                return;
            }
            const rect = view.getBoundingClientRect();
            const localX = event.clientX - rect.left + (scrollRef.current?.scrollLeft ?? 0);
            const localY = event.clientY - rect.top;

            if (localY > HEADER_HEIGHT || localX < DEPTH_TRACK_WIDTH) {
                return;
            }

            const track = engineRef.current?.getTrackAtX(localX);
            if (!track) {
                return;
            }

            const owningPanel = activeCanvas.panels.find((panel) => panel.tracks.some((item) => item.trackId === track.trackId));
            const startIndex = owningPanel?.tracks.findIndex((item) => item.trackId === track.trackId) ?? -1;
            if (!owningPanel || startIndex < 0) {
                return;
            }

            trackDragRef.current = { panelId: owningPanel.panelId, trackId: track.trackId, startIndex, startX: event.clientX, hasMoved: false };
            setIsDraggingTrack(true);
        };

        view.addEventListener('pointerdown', handlePointerDown);
        return () => view.removeEventListener('pointerdown', handlePointerDown);
    }, [activeCanvas, trackLayoutItems, engineRef, scrollRef]);

    useEffect(() => {
        if (!isDraggingTrack) {
            return;
        }

        const handleMouseMove = (event: MouseEvent) => {
            if (!activeCanvas || !activeCanvasId) {
                return;
            }
            const dragState = trackDragRef.current;
            if (!dragState) {
                return;
            }

            if (!dragState.hasMoved && Math.abs(event.clientX - dragState.startX) < 6) {
                return;
            }
            dragState.hasMoved = true;

            const panel = activeCanvas.panels.find((item) => item.panelId === dragState.panelId);
            if (!panel) {
                return;
            }

            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const surfaceRect = surfaceRef.current?.getBoundingClientRect();
            const localX = surfaceRect ? event.clientX - surfaceRect.left + scrollLeft : event.clientX;
            const panelTracks = trackLayoutItems.filter((item) => item.panelId === dragState.panelId);

            if (panelTracks.length === 0) {
                return;
            }

            let targetIndex = panelTracks.length - 1;
            for (let index = 0; index < panelTracks.length; index += 1) {
                const midpoint = panelTracks[index].x + panelTracks[index].width / 2;
                if (localX < midpoint) {
                    targetIndex = index;
                    break;
                }
            }

            const currentIndex = panel.tracks.findIndex((item) => item.trackId === dragState.trackId);
            if (currentIndex >= 0 && targetIndex !== currentIndex) {
                reorderTrack(activeCanvasId, dragState.panelId, currentIndex, targetIndex);
            }
        };

        const handleMouseUp = () => {
            setIsDraggingTrack(false);
            trackDragRef.current = null;
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDraggingTrack, activeCanvas, activeCanvasId, reorderTrack, trackLayoutItems, surfaceRef, scrollRef]);

    return { isDraggingTrack, trackDragRef };
}

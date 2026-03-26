import { useState, useRef, useEffect } from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';

interface UseTrackResizeParams {
    activeCanvasId: string | null;
    activeCanvas: {
        panels: Array<{
            panelId: string;
            tracks: Array<{ trackId: string; width: number; curves: CurveOnTrack[] }>;
        }>;
    } | null;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: { width: number }) => void;
}

export function useTrackResize(params: UseTrackResizeParams) {
    const { activeCanvasId, activeCanvas, updateTrackProperties } = params;

    const [isResizingTrack, setIsResizingTrack] = useState(false);
    const trackResizeRef = useRef<{ panelId: string; trackId: string; startX: number; startWidth: number } | null>(null);

    const handleTrackResizeStart = (panelId: string, trackId: string, event: React.MouseEvent<HTMLDivElement>) => {
        if (!activeCanvasId) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const panel = activeCanvas?.panels.find((item) => item.panelId === panelId);
        const track = panel?.tracks.find((item) => item.trackId === trackId);
        if (!track) {
            return;
        }
        trackResizeRef.current = {
            panelId,
            trackId,
            startX: event.clientX,
            startWidth: track.width,
        };
        setIsResizingTrack(true);
    };

    useEffect(() => {
        if (!isResizingTrack) {
            return;
        }

        const handleMouseMove = (event: MouseEvent) => {
            const resizeState = trackResizeRef.current;
            if (!resizeState || !activeCanvasId) {
                return;
            }

            const delta = event.clientX - resizeState.startX;
            const nextWidth = Math.max(120, resizeState.startWidth + delta);
            updateTrackProperties(activeCanvasId, resizeState.panelId, resizeState.trackId, { width: nextWidth });
        };

        const handleMouseUp = () => {
            setIsResizingTrack(false);
            trackResizeRef.current = null;
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizingTrack, activeCanvasId, updateTrackProperties]);

    return { isResizingTrack, trackResizeRef, handleTrackResizeStart };
}

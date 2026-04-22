import { useEffect, useCallback } from 'react';
import type { CanvasDocument, CurveOnTrack } from '../../canvas-engine/models';
import { HEADER_HEIGHT } from '../../canvas-engine/DepthTrack';
import { valueToPixel } from '../../canvas-engine/viewportUtils';
import { resolveReferenceValue } from './useCurveFill';

interface TrackLayoutItem { panelId: string; trackId: string; x: number; width: number; }

interface Params {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    activeCanvas: CanvasDocument | null;
    trackLayoutItems: TrackLayoutItem[];
    zoomWithFactor: (factor: number) => void;
    handleBaselineDragStart: (panelId: string, trackId: string, curve: CurveOnTrack) => void;
}

export function useCanvasSurfaceHandlers({ surfaceRef, scrollRef, activeCanvas, trackLayoutItems, zoomWithFactor, handleBaselineDragStart }: Params) {
    const handleWheel = useCallback((e: WheelEvent) => {
        if (!activeCanvas || (!e.ctrlKey && !e.metaKey)) return;
        e.preventDefault();
        zoomWithFactor(e.deltaY > 0 ? 1.2 : 0.85);
    }, [activeCanvas, zoomWithFactor]);

    useEffect(() => {
        const el = surfaceRef.current;
        if (!el) return;
        el.addEventListener('wheel', handleWheel, { passive: false });
        return () => { el.removeEventListener('wheel', handleWheel); };
    }, [surfaceRef, handleWheel]);

    const onMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
        surfaceRef.current?.focus();
        if (event.button !== 0) return;
        const surfaceRect = surfaceRef.current?.getBoundingClientRect();
        if (!surfaceRect || !activeCanvas) return;
        const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
        const localX = event.clientX - surfaceRect.left + scrollLeft;
        const localY = event.clientY - surfaceRect.top;
        if (localY <= HEADER_HEIGHT) return;
        const targetTrackLayout = trackLayoutItems.find((item) => localX >= item.x && localX <= item.x + item.width);
        if (!targetTrackLayout) return;
        const panel = activeCanvas.panels.find((p) => p.panelId === targetTrackLayout.panelId);
        const track = panel?.tracks.find((t) => t.trackId === targetTrackLayout.trackId);
        if (!panel || !track) return;
        let nearest: { curve: CurveOnTrack; distance: number } | null = null;
        for (const curve of track.curves) {
            if (curve.fill?.mode !== 'reference') continue;
            const baselineX = targetTrackLayout.x + valueToPixel(resolveReferenceValue(curve), curve.scaleMin, curve.scaleMax, targetTrackLayout.width, 0, curve.scaleType, curve.scaleReversed);
            const distance = Math.abs(localX - baselineX);
            if (distance <= 12 && (!nearest || distance < nearest.distance)) nearest = { curve, distance };
        }
        if (nearest) handleBaselineDragStart(panel.panelId, track.trackId, nearest.curve);
    };

    return { onMouseDown };
}

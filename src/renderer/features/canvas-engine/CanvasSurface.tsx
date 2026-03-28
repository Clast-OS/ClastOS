import React from 'react';
import type { CanvasDocument, CurveOnTrack } from './models';
import { HEADER_HEIGHT } from './DepthTrack';
import { valueToPixel } from './viewportUtils';
import { resolveReferenceValue } from '../canvas/hooks/useCurveFill';
import type { TrackLayoutItem } from '../canvas/hooks/useCanvasSelectors';

interface CanvasSurfaceProps {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    containerRef: React.RefObject<HTMLDivElement | null>;
    activeCanvas: CanvasDocument | null;
    trackLayout: { items: TrackLayoutItem[]; totalWidth: number };
    canvasWidth: number;
    onDragOver: React.DragEventHandler<HTMLDivElement>;
    onDragLeave: React.DragEventHandler<HTMLDivElement>;
    onDrop: React.DragEventHandler<HTMLDivElement>;
    onContextMenu: React.MouseEventHandler<HTMLDivElement>;
    onKeyDown: React.KeyboardEventHandler<HTMLDivElement>;
    onTrackResizeStart: (panelId: string, trackId: string, event: React.MouseEvent<HTMLDivElement>) => void;
    onBaselineDragStart: (panelId: string, trackId: string, curve: CurveOnTrack) => void;
    zoomWithFactor: (factor: number) => void;
    children?: React.ReactNode;
}

const CanvasSurface: React.FC<CanvasSurfaceProps> = ({
    surfaceRef,
    scrollRef,
    containerRef,
    activeCanvas,
    trackLayout,
    canvasWidth,
    onDragOver,
    onDragLeave,
    onDrop,
    onContextMenu,
    onKeyDown,
    onTrackResizeStart,
    onBaselineDragStart,
    zoomWithFactor,
    children,
}) => {
    const handleMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
        surfaceRef.current?.focus();
        if (event.button !== 0) return;
        const surfaceRect = surfaceRef.current?.getBoundingClientRect();
        if (!surfaceRect || !activeCanvas) return;
        const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
        const localX = event.clientX - surfaceRect.left + scrollLeft;
        const localY = event.clientY - surfaceRect.top;
        if (localY <= HEADER_HEIGHT) return;

        const targetTrackLayout = trackLayout.items.find((item) => localX >= item.x && localX <= item.x + item.width);
        if (!targetTrackLayout) return;
        const panel = activeCanvas.panels.find((p) => p.panelId === targetTrackLayout.panelId);
        const track = panel?.tracks.find((t) => t.trackId === targetTrackLayout.trackId);
        if (!panel || !track) return;

        let nearest: { curve: CurveOnTrack; distance: number } | null = null;
        for (const curve of track.curves) {
            if (curve.fill?.mode !== 'reference') continue;
            const referenceValue = resolveReferenceValue(curve);
            const baselineX = targetTrackLayout.x + valueToPixel(
                referenceValue,
                curve.scaleMin,
                curve.scaleMax,
                targetTrackLayout.width,
                0,
                curve.scaleType,
                curve.scaleReversed,
            );
            const distance = Math.abs(localX - baselineX);
            if (distance <= 6 && (!nearest || distance < nearest.distance)) {
                nearest = { curve, distance };
            }
        }
        if (nearest) {
            onBaselineDragStart(panel.panelId, track.trackId, nearest.curve);
        }
    };

    const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
        if (!activeCanvas) return;
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        const factor = event.deltaY > 0 ? 1.2 : 0.85;
        zoomWithFactor(factor);
    };

    return (
        <div
            ref={surfaceRef}
            className="flex-1 relative overflow-hidden"
            tabIndex={0}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onContextMenu={onContextMenu}
            onKeyDown={onKeyDown}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
        >
            <div ref={scrollRef} className="absolute inset-0 overflow-x-auto overflow-y-hidden">
                <div className="relative h-full" style={{ width: `${canvasWidth}px` }}>
                    <div ref={containerRef} className="absolute inset-0" />
                    {activeCanvas && trackLayout.items.map((item) => (
                        <div
                            key={`resize-${item.trackId}`}
                            className="absolute top-0 h-full w-[6px] cursor-col-resize"
                            style={{ left: item.x + item.width - 3 }}
                            onMouseDown={(event) => onTrackResizeStart(item.panelId, item.trackId, event)}
                        />
                    ))}
                </div>
            </div>
            {children}
        </div>
    );
};

export default CanvasSurface;

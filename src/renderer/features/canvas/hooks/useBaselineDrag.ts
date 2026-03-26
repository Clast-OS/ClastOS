import { useState, useRef, useEffect } from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';

interface TrackLayoutItem {
    panelId: string;
    trackId: string;
    x: number;
    width: number;
}

interface UseBaselineDragParams {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    activeCanvasId: string | null;
    trackLayoutItems: TrackLayoutItem[];
    pixelToCurveValue: (x: number, curve: CurveOnTrack, trackWidth: number) => number;
    resolveReferenceFillDefaults: (curve: CurveOnTrack) => {
        color: string;
        positiveColor: string;
        negativeColor: string;
        opacity: number;
    };
    resolveFillOrder: (curve: CurveOnTrack) => number;
    updateCurveProperties: (
        canvasId: string,
        panelId: string,
        trackId: string,
        instanceId: string,
        updates: Record<string, unknown>,
    ) => void;
}

export function useBaselineDrag(params: UseBaselineDragParams) {
    const {
        surfaceRef,
        scrollRef,
        activeCanvasId,
        trackLayoutItems,
        pixelToCurveValue,
        resolveReferenceFillDefaults,
        resolveFillOrder,
        updateCurveProperties,
    } = params;

    const [isDraggingBaseline, setIsDraggingBaseline] = useState(false);
    const baselineDragRef = useRef<{ panelId: string; trackId: string; curve: CurveOnTrack } | null>(null);

    const handleBaselineDragStart = (panelId: string, trackId: string, curve: CurveOnTrack) => {
        baselineDragRef.current = {
            panelId,
            trackId,
            curve,
        };
        setIsDraggingBaseline(true);
    };

    useEffect(() => {
        if (!isDraggingBaseline) {
            return;
        }

        const handleMouseMove = (event: MouseEvent) => {
            if (!activeCanvasId) {
                return;
            }
            const dragState = baselineDragRef.current;
            if (!dragState) {
                return;
            }

            const surfaceRect = surfaceRef.current?.getBoundingClientRect();
            if (!surfaceRect) {
                return;
            }
            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const localX = event.clientX - surfaceRect.left + scrollLeft;

            const targetTrack = trackLayoutItems.find((item) => item.trackId === dragState.trackId);
            if (!targetTrack) {
                return;
            }
            const clampedX = Math.max(targetTrack.x, Math.min(localX, targetTrack.x + targetTrack.width));
            const value = pixelToCurveValue(clampedX - targetTrack.x, dragState.curve, targetTrack.width);
            const fillDefaults = resolveReferenceFillDefaults(dragState.curve);
            updateCurveProperties(activeCanvasId, dragState.panelId, dragState.trackId, dragState.curve.instanceId, {
                fill: {
                    mode: 'reference',
                    referenceValue: value,
                    ...fillDefaults,
                    order: resolveFillOrder(dragState.curve),
                },
            });
        };

        const handleMouseUp = () => {
            setIsDraggingBaseline(false);
            baselineDragRef.current = null;
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDraggingBaseline, activeCanvasId, trackLayoutItems, updateCurveProperties, pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, surfaceRef, scrollRef]);

    return { isDraggingBaseline, baselineDragRef, handleBaselineDragStart };
}

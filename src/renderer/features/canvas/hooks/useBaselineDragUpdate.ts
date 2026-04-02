import type { CurveOnTrack } from '../../canvas-engine/models';
import type { BaselineDragUpdateDeps } from './baselineDragHelpers';
import { getLocalX, computeFillValue } from './baselineDragHelpers';

interface DragState {
    panelId: string;
    trackId: string;
    curve: CurveOnTrack;
}

export function createBaselineDragHandlers(
    dragState: DragState,
    deps: BaselineDragUpdateDeps,
) {
    const {
        activeCanvasId, trackLayoutItems, surfaceRef, scrollRef,
        pixelToCurveValue, resolveReferenceFillDefaults,
        resolveFillOrder, updateCurveProperties,
    } = deps;

    const handleMouseMove = (event: MouseEvent) => {
        if (!activeCanvasId) return;
        const surfaceRect = surfaceRef.current?.getBoundingClientRect();
        if (!surfaceRect) return;
        const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
        const localX = getLocalX(event, surfaceRect, scrollLeft);

        const targetTrack = trackLayoutItems.find(
            (item) => item.trackId === dragState.trackId,
        );
        if (!targetTrack) return;

        const value = computeFillValue(
            localX, targetTrack, dragState.curve, pixelToCurveValue,
        );
        const fillDefaults = resolveReferenceFillDefaults(dragState.curve);

        updateCurveProperties(
            activeCanvasId, dragState.panelId, dragState.trackId,
            dragState.curve.instanceId,
            {
                fill: {
                    mode: 'reference', referenceValue: value,
                    ...fillDefaults, order: resolveFillOrder(dragState.curve),
                },
            },
        );
    };

    const handleMouseUp = (onEnd: () => void) => { onEnd(); };

    return { handleMouseMove, handleMouseUp };
}

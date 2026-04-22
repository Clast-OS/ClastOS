import { useState, useEffect } from 'react';
import { useBaselineDragStart } from './useBaselineDragStart';
import { createBaselineDragHandlers } from './useBaselineDragUpdate';
import type { UseBaselineDragParams } from './useBaselineDragTypes';

export function useBaselineDrag(params: UseBaselineDragParams) {
    const { surfaceRef, scrollRef, activeCanvasId, trackLayoutItems, pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, updateCurveProperties } = params;

    const [isDraggingBaseline, setIsDraggingBaseline] = useState(false);
    const { dragState, handleBaselineDragStart, clearDragState } = useBaselineDragStart({ setIsDraggingBaseline });

    useEffect(() => {
        if (!dragState) return;
        const handlers = createBaselineDragHandlers(dragState, {
            activeCanvasId, trackLayoutItems, surfaceRef, scrollRef,
            pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, updateCurveProperties,
        });
        const onEnd = () => { setIsDraggingBaseline(false); clearDragState(); };
        const onMouseMove = (event: MouseEvent) => handlers.handleMouseMove(event);
        const onMouseUp = () => handlers.handleMouseUp(onEnd);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
        return () => { window.removeEventListener('mousemove', onMouseMove); window.removeEventListener('mouseup', onMouseUp); };
    }, [dragState, activeCanvasId, trackLayoutItems, updateCurveProperties, pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, surfaceRef, scrollRef]);

    return { isDraggingBaseline, handleBaselineDragStart };
}

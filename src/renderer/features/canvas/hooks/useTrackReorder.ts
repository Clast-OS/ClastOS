import { useState, useRef, useEffect } from 'react';
import { handleTrackDragStart } from './useTrackReorderDragStart';
import { handleTrackDragUpdate } from './useTrackReorderUpdate';
import type { UseTrackReorderParams } from './useTrackReorderTypes';

export function useTrackReorder(params: UseTrackReorderParams) {
    const { engineRef, surfaceRef, scrollRef, activeCanvas, activeCanvasId, trackLayoutItems, reorderTrack } = params;

    const [isDraggingTrack, setIsDraggingTrack] = useState(false);
    const trackDragRef = useRef<{ panelId: string; trackId: string; startIndex: number; startX: number; hasMoved: boolean } | null>(null);

    useEffect(() => {
        const view = engineRef.current?.getView();
        if (!view) return;
        const handlePointerDown = (event: PointerEvent) => {
            const result = handleTrackDragStart(event, engineRef, scrollRef, activeCanvas);
            if (!result) return;
            trackDragRef.current = { ...result, hasMoved: false };
            setIsDraggingTrack(true);
        };
        view.addEventListener('pointerdown', handlePointerDown);
        return () => view.removeEventListener('pointerdown', handlePointerDown);
    }, [activeCanvas, trackLayoutItems, engineRef, scrollRef]);

    useEffect(() => {
        if (!isDraggingTrack) return;
        const handleMouseMove = (event: MouseEvent) => {
            if (!trackDragRef.current) return;
            handleTrackDragUpdate(event, trackDragRef.current, activeCanvas, activeCanvasId, trackLayoutItems, surfaceRef, scrollRef, reorderTrack);
        };
        const handleMouseUp = () => { setIsDraggingTrack(false); trackDragRef.current = null; };
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleMouseUp); };
    }, [isDraggingTrack, activeCanvas, activeCanvasId, reorderTrack, trackLayoutItems, surfaceRef, scrollRef]);

    return { isDraggingTrack, trackDragRef };
}

import { useState } from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';

interface UseBaselineDragStartParams {
    setIsDraggingBaseline: (value: boolean) => void;
}

export function useBaselineDragStart(params: UseBaselineDragStartParams) {
    const { setIsDraggingBaseline } = params;
    const [dragState, setDragState] = useState<{
        panelId: string;
        trackId: string;
        curve: CurveOnTrack;
    } | null>(null);

    const handleBaselineDragStart = (
        panelId: string,
        trackId: string,
        curve: CurveOnTrack,
    ) => {
        setDragState({ panelId, trackId, curve });
        setIsDraggingBaseline(true);
    };

    const clearDragState = () => setDragState(null);

    return { dragState, handleBaselineDragStart, clearDragState };
}

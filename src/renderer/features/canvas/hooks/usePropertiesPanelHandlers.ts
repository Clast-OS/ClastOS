import type { CurveOnTrack, Track, CanvasDocument } from '../../canvas-engine/models';
import { usePropertiesPanelCurveHandlers } from './usePropertiesPanelCurveHandlers';
import { usePropertiesPanelTrackHandlers } from './usePropertiesPanelTrackHandlers';

interface CurveContext {
    panelId: string;
    track: { trackId: string; curves: CurveOnTrack[] };
    curve: CurveOnTrack;
}

interface UsePropertiesPanelHandlersParams {
    activeCanvas: CanvasDocument | null;
    selectedCurveContext: CurveContext | null;
    selectedTrack: Track | null;
    selectedTrackContext: { panelId: string; index: number; track: Track } | null;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: Partial<CurveOnTrack>) => void;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<Track>) => void;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    moveSelectedTrack: (direction: -1 | 1) => void;
}

export function usePropertiesPanelHandlers(params: UsePropertiesPanelHandlersParams) {
    const { activeCanvas, selectedCurveContext, selectedTrack, selectedTrackContext, updateCurveProperties, updateTrackProperties, removeCurveFromTrack, removeTrack, moveSelectedTrack } = params;

    const curveHandlers = usePropertiesPanelCurveHandlers({ activeCanvas, selectedCurveContext, updateCurveProperties, removeCurveFromTrack });
    const trackHandlers = usePropertiesPanelTrackHandlers({ activeCanvas, selectedTrack, selectedTrackContext, selectedCurveContext, updateCurveProperties, updateTrackProperties, removeTrack, moveSelectedTrack });

    return { ...curveHandlers, ...trackHandlers };
}

import type { Track, CanvasDocument, CurveOnTrack } from '../../canvas-engine/models';
import { useCanvasStore } from '../../../stores/canvasStore';

interface CurveContext {
    panelId: string;
    track: { trackId: string; curves: CurveOnTrack[] };
    curve: CurveOnTrack;
}

interface TrackHandlerDeps {
    activeCanvas: CanvasDocument | null;
    selectedTrack: Track | null;
    selectedTrackContext: { panelId: string; index: number; track: Track } | null;
    selectedCurveContext: CurveContext | null;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: Partial<CurveOnTrack>) => void;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<Track>) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    moveSelectedTrack: (direction: -1 | 1) => void;
}

export function usePropertiesPanelTrackHandlers(deps: TrackHandlerDeps) {
    const { activeCanvas, selectedTrack, selectedTrackContext, selectedCurveContext, updateCurveProperties, updateTrackProperties, removeTrack, moveSelectedTrack } = deps;

    const findOwningPanel = (trackId: string) =>
        activeCanvas?.panels.find((p) => p.tracks.some((t) => t.trackId === trackId)) ?? null;

    const onUpdateTrack = (updates: Partial<Track>) => {
        if (!activeCanvas || !selectedTrack) return;
        const op = findOwningPanel(selectedTrack.trackId);
        if (!op) return;
        updateTrackProperties(activeCanvas.canvasId, op.panelId, selectedTrack.trackId, updates);
    };

    const onRemoveTrack = () => {
        if (!activeCanvas || !selectedTrack) return;
        const op = findOwningPanel(selectedTrack.trackId);
        if (!op) return;
        removeTrack(activeCanvas.canvasId, op.panelId, selectedTrack.trackId);
    };

    const onMoveTrackLeft = selectedTrackContext && selectedTrackContext.index > 0 ? () => moveSelectedTrack(-1) : undefined;

    const onMoveTrackRight = selectedTrackContext && activeCanvas ? (() => {
        const panel = activeCanvas.panels.find((p) => p.panelId === selectedTrackContext.panelId);
        if (panel && selectedTrackContext.index < panel.tracks.length - 1) moveSelectedTrack(1);
    }) : undefined;

    const onSetTrackScaleType = (scaleType: 'linear' | 'log') => {
        if (!activeCanvas || !selectedTrack) return;
        const op = findOwningPanel(selectedTrack.trackId);
        if (!op) return;
        selectedTrack.curves.forEach((curve) => updateCurveProperties(activeCanvas.canvasId, op.panelId, selectedTrack.trackId, curve.instanceId, { scaleType }));
    };

    const onReorderCurve = (direction: -1 | 1) => {
        if (!activeCanvas || !selectedCurveContext) return;
        useCanvasStore.getState().reorderCurveOnTrack(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId, direction);
    };

    return { onUpdateTrack, onRemoveTrack, onMoveTrackLeft, onMoveTrackRight, onSetTrackScaleType, onReorderCurve };
}

import type { CurveOnTrack, Track, CanvasDocument } from '../../canvas-engine/models';
import { getCurvePreset, type CurvePresetId } from '../../canvas-engine/curvePresets';
import { useCanvasStore } from '../../../stores/canvasStore';

interface CurveContext {
    panelId: string;
    track: Track;
    curve: CurveOnTrack;
}

interface TrackContext {
    panelId: string;
    index: number;
    track: Track;
}

interface UsePropertiesPanelHandlersParams {
    activeCanvas: CanvasDocument | null;
    selectedCurveContext: CurveContext | null;
    selectedTrack: Track | null;
    selectedTrackContext: TrackContext | null;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: Partial<CurveOnTrack>) => void;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<Track>) => void;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    moveSelectedTrack: (direction: -1 | 1) => void;
}

function findOwningPanel(activeCanvas: CanvasDocument, trackId: string) {
    return activeCanvas.panels.find((p) => p.tracks.some((t) => t.trackId === trackId)) ?? null;
}

export function usePropertiesPanelHandlers(params: UsePropertiesPanelHandlersParams) {
    const {
        activeCanvas, selectedCurveContext, selectedTrack, selectedTrackContext,
        updateCurveProperties, updateTrackProperties, removeCurveFromTrack, removeTrack, moveSelectedTrack,
    } = params;

    const onUpdateCurve = (updates: Partial<CurveOnTrack>) => {
        if (!activeCanvas || !selectedCurveContext) return;
        updateCurveProperties(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId, updates);
    };

    const onUpdateTrack = (updates: Partial<Track>) => {
        if (!activeCanvas || !selectedTrack) return;
        const op = findOwningPanel(activeCanvas, selectedTrack.trackId);
        if (!op) return;
        updateTrackProperties(activeCanvas.canvasId, op.panelId, selectedTrack.trackId, updates);
    };

    const onApplyPreset = (presetId: CurvePresetId) => {
        if (!activeCanvas || !selectedCurveContext) return;
        const preset = getCurvePreset(presetId);
        if (!preset) return;
        updateCurveProperties(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId, preset.updates);
    };

    const onRemoveCurve = () => {
        if (!activeCanvas || !selectedCurveContext) return;
        removeCurveFromTrack(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId);
    };

    const onRemoveTrack = () => {
        if (!activeCanvas || !selectedTrack) return;
        const op = findOwningPanel(activeCanvas, selectedTrack.trackId);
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
        const op = findOwningPanel(activeCanvas, selectedTrack.trackId);
        if (!op) return;
        selectedTrack.curves.forEach((curve) => updateCurveProperties(activeCanvas.canvasId, op.panelId, selectedTrack.trackId, curve.instanceId, { scaleType }));
    };

    const onReorderCurve = (direction: -1 | 1) => {
        if (!activeCanvas || !selectedCurveContext) return;
        useCanvasStore.getState().reorderCurveOnTrack(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId, direction);
    };

    return { onUpdateCurve, onUpdateTrack, onApplyPreset, onRemoveCurve, onRemoveTrack, onMoveTrackLeft, onMoveTrackRight, onSetTrackScaleType, onReorderCurve };
}

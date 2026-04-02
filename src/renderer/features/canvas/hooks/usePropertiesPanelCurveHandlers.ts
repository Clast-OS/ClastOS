import type { CurveOnTrack, CanvasDocument } from '../../canvas-engine/models';
import { getCurvePreset, type CurvePresetId } from '../../canvas-engine/curvePresets';

interface CurveContext {
    panelId: string;
    track: { trackId: string; curves: CurveOnTrack[] };
    curve: CurveOnTrack;
}

interface CurveHandlerDeps {
    activeCanvas: CanvasDocument | null;
    selectedCurveContext: CurveContext | null;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: Partial<CurveOnTrack>) => void;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
}

export function usePropertiesPanelCurveHandlers(deps: CurveHandlerDeps) {
    const { activeCanvas, selectedCurveContext, updateCurveProperties, removeCurveFromTrack } = deps;

    const onUpdateCurve = (updates: Partial<CurveOnTrack>) => {
        if (!activeCanvas || !selectedCurveContext) return;
        updateCurveProperties(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId, updates);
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

    return { onUpdateCurve, onApplyPreset, onRemoveCurve };
}

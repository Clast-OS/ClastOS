import type { CanvasEngineInternals } from './canvasEngineInternals';
import { renderCanvas } from './CanvasRenderer';
import { handleWheel, handleMouseMove, handlePointerDown, handleMouseLeave } from './CanvasInteractions';
import { engineSetDirty } from './canvasEngineInternals';

export function engineRender(state: CanvasEngineInternals) {
    renderCanvas(
        state.wellGroups,
        state.curveTracks,
        state.flattenedTracks,
        state.canvasDocument,
        state.curveDataMap,
        state.fullDepthRange,
        state.cursorDepth,
        state.selectedTrackId,
        state.selectionGraphics,
        state.selectionColor,
        state.selectedDepths,
        state.formationTopsGraphics,
        state.formationLabelsContainer,
        state.formationTops,
        state.app.screen.height,
        state.selectedCurveInstanceId,
        state.selectedCurveInstanceIds,
        state.unitSystem,
    );
}

export function engineOnWheel(state: CanvasEngineInternals, e: WheelEvent) {
    handleWheel(e, state.canvasDocument, state.app.screen.height, state.options);
}

export function engineOnMouseMove(state: CanvasEngineInternals, e: MouseEvent) {
    const r = handleMouseMove(e, state.crosshair, state.crosshairEnabled, state.canvasDocument, state.app.screen.height, state.options);
    if (r.dirty) { state.cursorDepth = r.cursorDepth; engineSetDirty(state); }
}

export function engineOnPointerDown(state: CanvasEngineInternals, e: PointerEvent) {
    handlePointerDown(e, state.flattenedTracks, state.curveTracks, state.options);
}

export function engineOnMouseLeave(state: CanvasEngineInternals) {
    handleMouseLeave(state.crosshair, state.options);
    engineSetDirty(state);
}

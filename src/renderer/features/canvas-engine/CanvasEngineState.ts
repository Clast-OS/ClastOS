import type { CanvasDocument, CurveData } from './models';
import type { FormationTop } from '../../lib/formationTopsApi';
import type { CanvasEngineInternals } from './canvasEngineInternals';
import type { CanvasTheme } from '../crossplot/types/theme';
import { resolveDropTarget, type CurveDropTarget } from './DropTargetResolver';
import { rebuildTracks } from './CanvasEngineSetup';
import { engineSetDirty } from './canvasEngineInternals';
import { colorToHexNumber } from './crossplotColorUtils';
import { engineRender } from './CanvasEngineEvents';

interface DepthRange { depthFrom: number; depthTo: number; }

export type { CurveDropTarget } from './DropTargetResolver';

export function engineSetCanvas(state: CanvasEngineInternals, doc: CanvasDocument | null, data: Map<string, CurveData>, range: DepthRange | null, trackId: string | null, curveId: string | null, curveIds: string[], unit: string | null) {
    state.canvasDocument = doc;
    state.curveDataMap = data;
    state.fullDepthRange = range;
    state.selectedTrackId = trackId;
    state.selectedCurveInstanceId = curveId;
    state.selectedCurveInstanceIds = curveIds;
    state.unitSystem = unit;
    engineRebuildTracks(state);
    engineSetDirty(state);
}

export function engineGetDropTargetAtX(state: CanvasEngineInternals, x: number): CurveDropTarget | null {
    return resolveDropTarget(x, state.flattenedTracks, state.canvasDocument);
}

export function engineRebuildTracks(state: CanvasEngineInternals) {
    state.wellGroups = rebuildTracks(state.canvasDocument, state.curveTracks, state.app.stage, state.depthTrackContainer, state.wellGroups);
    state.flattenedTracks = state.wellGroups.flatMap((g) => g.tracks);
}

export function engineSetRenderingEnabled(state: CanvasEngineInternals, enabled: boolean) {
    state.renderingEnabled = enabled;
    if (enabled) {
        const w = state.container.clientWidth, h = state.container.clientHeight;
        if (w > 0 && h > 0) state.app.renderer.resize(w, h);
        engineRender(state);
        state.app.render();
        state.isDirty = false;
    } else {
        state.crosshair.clear();
        state.cursorDepth = null;
        state.options.onCursorDepthChange?.(null);
        state.options.onCursorPositionChange?.(null);
    }
}

export function engineSetCrosshairEnabled(state: CanvasEngineInternals, enabled: boolean) {
    state.crosshairEnabled = enabled;
    if (!enabled) {
        state.crosshair.clear();
        state.cursorDepth = null;
        state.options.onCursorDepthChange?.(null);
        state.options.onCursorPositionChange?.(null);
    } else engineSetDirty(state);
}

export function engineSetSelectedDepths(state: CanvasEngineInternals, depths: string[], colorHex?: string) {
    state.selectedDepths = depths;
    if (colorHex) state.selectionColor = colorToHexNumber(colorHex);
    engineSetDirty(state);
}

export function engineSetTheme(state: CanvasEngineInternals, theme: CanvasTheme | null) {
    state.theme = theme;
    if (theme?.background && typeof theme.background === 'string') {
        try {
            const bg = colorToHexNumber(theme.background);
            if (state.app?.renderer?.background) state.app.renderer.background.color = bg;
        } catch { /* ignore */ }
    }
    engineSetDirty(state);
}

export function engineSetFormationTops(state: CanvasEngineInternals, tops: FormationTop[]) {
    state.formationTops = tops;
    engineSetDirty(state);
}

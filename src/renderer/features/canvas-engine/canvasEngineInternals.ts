import * as PIXI from 'pixi.js';
import type { CanvasDocument, CurveData } from './models';
import { CurveTrack } from './CurveTrack';
import type { RenderTrack } from './types';
import type { FormationTop } from '../../lib/formationTopsApi';
import type { InteractionHandlers } from './CanvasInteractions';
import type { CanvasTheme } from '../crossplot/types/theme';
import type { WellGroup } from './CanvasEngineSetup';

export interface CanvasEngineInternals {
    app: PIXI.Application;
    container: HTMLDivElement;
    depthTrackContainer: PIXI.Container;
    curveTracks: Map<string, CurveTrack>;
    crosshair: PIXI.Graphics;
    options: InteractionHandlers;
    canvasDocument: CanvasDocument | null;
    curveDataMap: Map<string, CurveData>;
    flattenedTracks: Array<RenderTrack & { panelId: string }>;
    wellGroups: WellGroup[];
    fullDepthRange: { depthFrom: number; depthTo: number } | null;
    cursorDepth: number | null;
    renderingEnabled: boolean;
    crosshairEnabled: boolean;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    unitSystem: string | null;
    selectionGraphics: PIXI.Graphics;
    selectedDepths: string[];
    selectionColor: number;
    formationTops: FormationTop[];
    formationTopsGraphics: PIXI.Graphics;
    formationLabelsContainer: PIXI.Container;
    theme: CanvasTheme | null;
    isDirty: boolean;
    resizeObserver: ResizeObserver | null;
    resizeTimerId: ReturnType<typeof setTimeout> | null;
    resizeFrameId: number | null;
}

export function engineSetDirty(state: CanvasEngineInternals) { state.isDirty = true; }

export function engineGetSelectionContext(state: CanvasEngineInternals) {
    return { curveId: state.selectedCurveInstanceId, curveIds: state.selectedCurveInstanceIds, unitSystem: state.unitSystem };
}

export function engineGetTrackAtX(state: CanvasEngineInternals, x: number) {
    return state.flattenedTracks.find((t) => x >= t.x && x <= t.x + t.width) ?? null;
}

export function engineDestroy(state: CanvasEngineInternals) {
    state.resizeObserver?.disconnect();
    if (state.resizeTimerId !== null) clearTimeout(state.resizeTimerId);
    if (state.resizeFrameId !== null) cancelAnimationFrame(state.resizeFrameId);
    state.app.destroy(true, { children: true });
}

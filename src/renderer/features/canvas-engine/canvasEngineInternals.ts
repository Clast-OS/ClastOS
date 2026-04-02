import * as PIXI from 'pixi.js';
import type { CanvasDocument, CurveData } from './models';
import { CurveTrack } from './CurveTrack';
import type { RenderTrack } from './types';
import type { FormationTop } from '../../lib/formationTopsApi';
import type { InteractionHandlers } from './CanvasInteractions';
import type { CanvasTheme } from '../crossplot/types/theme';

export interface CanvasEngineInternals {
    app: PIXI.Application;
    container: HTMLDivElement;
    curveTracks: Map<string, CurveTrack>;
    crosshair: PIXI.Graphics;
    options: InteractionHandlers;
    canvasDocument: CanvasDocument | null;
    curveDataMap: Map<string, CurveData>;
    flattenedTracks: Array<RenderTrack & { panelId: string }>;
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
    state.app.destroy(true, { children: true });
}

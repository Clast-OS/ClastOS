import * as PIXI from 'pixi.js';
import type { CanvasDocument, CurveData } from './models';
import type { FormationTop } from '../../lib/formationTopsApi';
import type { InteractionHandlers } from './CanvasInteractions';
import type { CanvasTheme } from '../crossplot/types';

export interface CanvasEngineState {
    canvasDocument: CanvasDocument | null;
    curveDataMap: Map<string, CurveData>;
    fullDepthRange: { depthFrom: number; depthTo: number } | null;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    unitSystem: string | null;
    cursorDepth: number | null;
    renderingEnabled: boolean;
    crosshairEnabled: boolean;
    formationTops: FormationTop[];
    selectedDepths: string[];
    selectionColor: number;
    theme: CanvasTheme | null;
}

export function createInitialState(): CanvasEngineState {
    return {
        canvasDocument: null, curveDataMap: new Map(), fullDepthRange: null,
        selectedTrackId: null, selectedCurveInstanceId: null, selectedCurveInstanceIds: [],
        unitSystem: null, cursorDepth: null, renderingEnabled: true, crosshairEnabled: true,
        formationTops: [], selectedDepths: [], selectionColor: 0x8B5CF6, theme: null,
    };
}

import { setupCanvasPixi } from './setupCanvasPixi';

export function setupPixiStage(container: HTMLDivElement) {
    const pixi = setupCanvasPixi(container);
    return {
        app: pixi.app, crosshair: pixi.crosshair, selectionGraphics: pixi.selectionGraphics,
        formationTopsGraphics: pixi.formationTopsGraphics, formationLabelsContainer: pixi.formationLabelsContainer,
        depthTrackContainer: pixi.depthTrackContainer,
    };
}

export function handleSetRenderingEnabled(renderingEnabled: boolean, container: HTMLDivElement, app: PIXI.Application, crosshair: PIXI.Graphics, options: InteractionHandlers) {
    if (renderingEnabled) {
        const w = container.clientWidth, h = container.clientHeight;
        if (w > 0 && h > 0) app.renderer.resize(w, h);
    } else {
        crosshair.clear();
        options.onCursorDepthChange?.(null);
        options.onCursorPositionChange?.(null);
    }
}

export function handleSetCrosshairEnabled(crosshairEnabled: boolean, crosshair: PIXI.Graphics, options: InteractionHandlers) {
    if (!crosshairEnabled) {
        crosshair.clear();
        options.onCursorDepthChange?.(null);
        options.onCursorPositionChange?.(null);
    }
}

export function handleSetTheme(theme: CanvasTheme | null, app: PIXI.Application) {
    if (theme?.background && typeof theme.background === 'string') {
        try {
            const bg = parseInt(theme.background.replace('#', '0x'), 16);
            if (app?.renderer?.background) app.renderer.background.color = bg;
        } catch { /* ignore */ }
    }
}

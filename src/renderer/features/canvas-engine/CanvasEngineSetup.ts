import * as PIXI from 'pixi.js';
import type { CanvasDocument, CurveData } from './models';
import { CurveTrack } from './CurveTrack';
import type { RenderTrack } from './types';
import type { FormationTop } from '../../lib/formationTopsApi';
import { setupCanvasPixi } from './setupCanvasPixi';
import type { CanvasTheme } from '../crossplot/types/theme';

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

export function createCanvasEngineState(): CanvasEngineState {
    return {
        canvasDocument: null, curveDataMap: new Map(), fullDepthRange: null,
        selectedTrackId: null, selectedCurveInstanceId: null, selectedCurveInstanceIds: [],
        unitSystem: null, cursorDepth: null, renderingEnabled: true, crosshairEnabled: true,
        formationTops: [], selectedDepths: [], selectionColor: 0x8B5CF6, theme: null,
    };
}

export function setupPixiStage(container: HTMLDivElement): { app: PIXI.Application; crosshair: PIXI.Graphics; selectionGraphics: PIXI.Graphics; formationTopsGraphics: PIXI.Graphics; formationLabelsContainer: PIXI.Container; depthTrackContainer: PIXI.Container } {
    const pixi = setupCanvasPixi(container);
    return {
        app: pixi.app,
        crosshair: pixi.crosshair,
        selectionGraphics: pixi.selectionGraphics,
        formationTopsGraphics: pixi.formationTopsGraphics,
        formationLabelsContainer: pixi.formationLabelsContainer,
        depthTrackContainer: pixi.depthTrackContainer,
    };
}

export function rebuildTracks(
    canvasDocument: CanvasDocument | null,
    curveTracks: Map<string, CurveTrack>,
    stage: PIXI.Container,
): Array<RenderTrack & { panelId: string; x: number }> {
    const used = new Set<string>();
    const flattened: Array<RenderTrack & { panelId: string; x: number }> = [];
    if (!canvasDocument) return flattened;
    let cx = 80;
    canvasDocument.panels.forEach((panel) => {
        panel.tracks.forEach((track) => {
            flattened.push({ ...track, panelId: panel.panelId, x: cx });
            used.add(track.trackId);
            cx += track.width;
            if (!curveTracks.has(track.trackId)) {
                const ct = new CurveTrack();
                curveTracks.set(track.trackId, ct);
                stage.addChild(ct.container);
            }
        });
    });
    curveTracks.forEach((track, id) => {
        if (!used.has(id)) { stage.removeChild(track.container); curveTracks.delete(id); }
    });
    return flattened;
}

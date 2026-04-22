import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import type { CanvasDocument, CurveData } from './models';
import type { CurveTrack } from './CurveTrack';
import type { DepthTrack as DepthTrackClass } from './DepthTrack';
import type { FormationTop } from '../../lib/formationTopsApi';
import { computePrimaryViewport, computePanelViewport } from './ViewportCalculator';
import { renderFormationTops } from './FormationTopsRenderer';
import type { RenderTrack } from './types';

type FlattenedTrack = RenderTrack & { panelId: string };

export function renderCanvas(
    depthTrack: DepthTrackClass,
    curveTracks: Map<string, CurveTrack>,
    flattenedTracks: FlattenedTrack[],
    canvasDocument: CanvasDocument | null,
    curveDataMap: Map<string, CurveData>,
    fullDepthRange: { depthFrom: number; depthTo: number } | null,
    cursorDepth: number | null,
    selectedTrackId: string | null,
    selectionGraphics: PIXI.Graphics,
    selectionColor: number,
    selectedDepths: string[],
    formationTopsGraphics: PIXI.Graphics,
    formationLabelsContainer: PIXI.Container,
    formationTops: FormationTop[],
    screenHeight: number,
    selectedCurveInstanceId: string | null,
    selectedCurveInstanceIds: string[],
    unitSystem: string | null,
): void {
    const primaryViewport = computePrimaryViewport(canvasDocument, screenHeight);
    if (!primaryViewport) {
        depthTrack.render({ depthFrom: 0, depthTo: 1000, pixelsPerUnit: Math.max((screenHeight - HEADER_HEIGHT) / 1000, 0.1) }, screenHeight);
        return;
    }
    depthTrack.render(primaryViewport.viewport, screenHeight, fullDepthRange?.depthFrom, fullDepthRange?.depthTo);
    selectionGraphics.clear();
    flattenedTracks.forEach((track) => {
        const curveTrack = curveTracks.get(track.trackId);
        if (!curveTrack || !canvasDocument) return;
        const panel = canvasDocument.panels.find((item) => item.panelId === track.panelId);
        if (!panel) return;
        const viewport = computePanelViewport(panel, screenHeight);
        const selIds = selectedCurveInstanceIds.length > 0 ? new Set(selectedCurveInstanceIds) : null;
        curveTrack.render(viewport, track, curveDataMap, screenHeight, cursorDepth, track.trackId === selectedTrackId, unitSystem as 'ft' | 'm' | null, selectedCurveInstanceId, selIds);
        selectionGraphics.beginFill(selectionColor, 0.15);
        selectedDepths.forEach((depthStr) => {
            const parts = depthStr.split('|');
            const depthValue = parts.length > 1 ? parseFloat(parts[1]) : parseFloat(parts[0]);
            if (!isNaN(depthValue) && depthValue >= viewport.depthFrom && depthValue <= viewport.depthTo) {
                const y = HEADER_HEIGHT + (depthValue - viewport.depthFrom) * viewport.pixelsPerUnit;
                const bandHeight = Math.max(1 * viewport.pixelsPerUnit, 2);
                selectionGraphics.drawRect(track.x, y - bandHeight / 2, track.width, bandHeight);
            }
        });
        selectionGraphics.endFill();
    });
    renderFormationTops(formationTopsGraphics, formationLabelsContainer, formationTops, flattenedTracks, primaryViewport.viewport);
}

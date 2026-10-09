import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import type { CanvasDocument, CurveData } from './models';
import type { CurveTrack } from './CurveTrack';
import type { FormationTop } from '../../lib/formationTopsApi';
import { computePrimaryViewport, computePanelViewport } from './ViewportCalculator';
import { DEFAULT_WELL_SEPARATOR_GAP } from './wellTrackLayout';
import { renderFormationTops } from './FormationTopsRenderer';
import type { RenderTrack } from './types';
import type { WellGroup } from './CanvasEngineSetup';

type FlattenedTrack = RenderTrack & { panelId: string };

export function renderCanvas(
    wellGroups: WellGroup[],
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
    const unit = unitSystem as 'ft' | 'm' | null;

    if (!primaryViewport) {
        // No document — render each depth track with a safe default viewport
        const defaultViewport = {
            depthFrom: 0,
            depthTo: 1000,
            pixelsPerUnit: Math.max((screenHeight - HEADER_HEIGHT) / 1000, 0.1),
        };
        wellGroups.forEach((g) => g.depthTrack.render(defaultViewport, screenHeight, undefined, undefined, unit, g.wellName));
        return;
    }

    // Render each well's depth track (they all share the primary viewport / zoom level)
    wellGroups.forEach((g) => {
        g.depthTrack.render(
            primaryViewport.viewport,
            screenHeight,
            fullDepthRange?.depthFrom,
            fullDepthRange?.depthTo,
            unit,
            g.wellName,
        );
    });

    selectionGraphics.clear();

    // Render curve tracks
    flattenedTracks.forEach((track) => {
        const curveTrack = curveTracks.get(track.trackId);
        if (!curveTrack || !canvasDocument) return;
        const panel = canvasDocument.panels.find((item) => item.panelId === track.panelId);
        if (!panel) return;
        const viewport = computePanelViewport(panel, screenHeight);
        const selIds = selectedCurveInstanceIds.length > 0 ? new Set(selectedCurveInstanceIds) : null;
        curveTrack.render(viewport, track, curveDataMap, screenHeight, cursorDepth, track.trackId === selectedTrackId, unit, selectedCurveInstanceId, selIds);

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

    // Draw a vertical separator line centred in the gap between each pair of wells
    if (wellGroups.length > 1) {
        const separatorGap = canvasDocument?.wellSeparatorWidth ?? DEFAULT_WELL_SEPARATOR_GAP;
        selectionGraphics.lineStyle(2, 0x3B82F6, 0.45);
        for (let i = 1; i < wellGroups.length; i++) {
            const x = wellGroups[i].depthTrackX - separatorGap / 2;
            selectionGraphics.moveTo(x, 0);
            selectionGraphics.lineTo(x, screenHeight);
        }
    }
}

import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT, DEPTH_TRACK_WIDTH } from './DepthTrack';
import type { CanvasDocument, CurveData } from './models';
import type { CurveTrack } from './CurveTrack';
import type { DepthTrack } from './DepthTrack';
import type { FormationTop } from '../../lib/formationTopsApi';
import { computePrimaryViewport, computePanelViewport } from './ViewportCalculator';

import type { RenderTrack } from './types';

type FlattenedTrack = RenderTrack & { panelId: string };

export function renderCanvas(
    depthTrack: DepthTrack,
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
        curveTrack.render(viewport, track, curveDataMap, screenHeight, cursorDepth, track.trackId === selectedTrackId);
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

function renderFormationTops(
    graphics: PIXI.Graphics,
    labelsContainer: PIXI.Container,
    tops: FormationTop[],
    flattenedTracks: FlattenedTrack[],
    viewport: { depthFrom: number; depthTo: number; pixelsPerUnit: number },
): void {
    graphics.clear();
    labelsContainer.removeChildren();
    if (!tops?.length) return;
    const { depthFrom, depthTo, pixelsPerUnit } = viewport;
    let totalWidth = DEPTH_TRACK_WIDTH;
    if (flattenedTracks.length > 0) {
        const last = flattenedTracks[flattenedTracks.length - 1];
        totalWidth = last.x + last.width;
    }
    const colors: Record<string, number> = { high: 0x22C55E, medium: 0xF59E0B, low: 0xEF4444 };
    const labelStyle = new PIXI.TextStyle({ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, fill: '#FFFFFF', fontWeight: '500' });
    for (const top of tops) {
        const depth = top.top_depth_md;
        if (depth < depthFrom || depth > depthTo) continue;
        const y = HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
        const color = colors[top.confidence] || 0xF59E0B;
        graphics.lineStyle(1, color, 0.8).moveTo(DEPTH_TRACK_WIDTH, y).lineTo(totalWidth, y);
        const nameText = new PIXI.Text(top.formation_name, labelStyle);
        nameText.x = DEPTH_TRACK_WIDTH + 8;
        nameText.y = y - 6;
        labelsContainer.addChild(nameText);
        const depthText = new PIXI.Text(`${depth.toFixed(1)}m`, { ...labelStyle, fontSize: 9, fill: '#94A3B8' });
        depthText.x = DEPTH_TRACK_WIDTH + 8 + nameText.width + 8;
        depthText.y = y - 5;
        labelsContainer.addChild(depthText);
    }
}

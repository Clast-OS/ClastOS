import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { resolveGridInterval } from './curveTrackUtils';
import { resolveVerticalPositions } from './curveTrackGridPositions';
import type { ViewportState, RenderTrack } from './types';

export function renderGrid(
    gridGraphics: PIXI.Graphics,
    viewport: ViewportState,
    track: RenderTrack,
    canvasHeight: number,
    isSelected: boolean,
    baseCurveZ: number,
    maxCurveZ: number,
) {
    const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };
    gridGraphics.zIndex = gridConfig.gridZOrder === 'above' ? maxCurveZ + 5 : baseCurveZ - 1;

    if (gridConfig.vertical !== 'none') {
        const scaleCurve = track.curves.find((c) => Number.isFinite(c.scaleMin) && Number.isFinite(c.scaleMax)) ?? track.curves[0];
        let positions = resolveVerticalPositions(track, gridConfig.vertical);
        if (scaleCurve?.scaleReversed) positions = positions.map((v) => 1 - v);
        gridGraphics.lineStyle(1, 0x1E2530, gridConfig.vertical === 'minor' ? 0.6 : 1);
        positions.forEach((pos) => {
            gridGraphics.moveTo(track.width * pos, HEADER_HEIGHT);
            gridGraphics.lineTo(track.width * pos, canvasHeight);
        });
    }

    if (gridConfig.horizontal) {
        const interval = gridConfig.horizontalInterval && Number.isFinite(gridConfig.horizontalInterval)
            ? gridConfig.horizontalInterval
            : resolveGridInterval(viewport.pixelsPerUnit);
        let depth = Math.ceil(viewport.depthFrom / interval) * interval;
        while (depth <= viewport.depthTo) {
            const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
            if (y > HEADER_HEIGHT && y < canvasHeight) {
                gridGraphics.lineStyle(1, 0x1E2530, 0.65);
                gridGraphics.moveTo(0, y);
                gridGraphics.lineTo(track.width, y);
            }
            depth += interval;
        }
    }

    gridGraphics.lineStyle(1, 0x233042, 1);
    gridGraphics.moveTo(track.width, HEADER_HEIGHT);
    gridGraphics.lineTo(track.width, canvasHeight);

    if (isSelected) {
        gridGraphics.lineStyle(1, 0x3B82F6, 0.45);
        gridGraphics.drawRect(0, HEADER_HEIGHT, track.width, canvasHeight - HEADER_HEIGHT);
    }
}

import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { valueToPixel } from './viewportUtils';
import type { Point } from './curveTrackUtils';
import type { CurveData, RenderTrack, ViewportState } from './types';

export function renderCurveLine(
    graphics: PIXI.Graphics,
    viewport: ViewportState,
    track: RenderTrack,
    curveIndex: number,
    curve: RenderTrack['curves'][number],
    data: CurveData,
    canvasHeight: number,
    isCurveSelected: boolean,
    baseCurveZ: number,
): Point[] {
    graphics.zIndex = baseCurveZ + curveIndex * 2 + 1;
    graphics.clear();

    const color = Number.parseInt(curve.color.replace('#', ''), 16);
    const renderWidth = isCurveSelected ? curve.lineWidth + 1 : curve.lineWidth;
    graphics.lineStyle({
        width: renderWidth,
        color,
        alpha: curve.opacity,
        join: PIXI.LINE_JOIN.ROUND,
        cap: PIXI.LINE_CAP.ROUND,
    });

    const points: Point[] = [];
    let started = false;

    for (let i = 0; i < data.depth.length; i += 1) {
        const depth = data.depth[i];
        const value = data.value[i];

        if (value === null || value === undefined || Number.isNaN(value) || value === -9999 || value === -999.25) {
            started = false;
            continue;
        }

        if (depth < viewport.depthFrom || depth > viewport.depthTo) {
            started = false;
            continue;
        }

        const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
        if (y < HEADER_HEIGHT || y > canvasHeight) {
            started = false;
            continue;
        }

        const x = valueToPixel(
            value,
            curve.scaleMin,
            curve.scaleMax,
            track.width,
            0,
            curve.scaleType,
            curve.scaleReversed,
        );

        if (!started) {
            graphics.moveTo(x, y);
            started = true;
        } else {
            graphics.lineTo(x, y);
        }

        points.push({ x, y });
    }

    return points;
}

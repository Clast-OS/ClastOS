import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { valueToPixel } from './viewportUtils';
import type { Point } from './curveTrackUtils';
import { resolvePixiColor } from './curveTrackUtils';
import type { CurveData, RenderTrack, ViewportState } from './types';
import { renderFillBetween } from './curveTrackRenderFillBetween';
import { buildRefSegments } from './curveTrackBuildRefSegments';

export function renderFill(
    fillGraphic: PIXI.Graphics,
    viewport: ViewportState,
    track: RenderTrack,
    curve: RenderTrack['curves'][number],
    curveDataMap: Map<string, CurveData>,
    renderedPoints: Map<string, Point[]>,
    canvasHeight: number,
    fillCurveIndex: number,
    baseCurveZ: number,
) {
    const fill = curve.fill;
    if (!fill || fill.mode === 'none') return;
    const points = renderedPoints.get(curve.instanceId);
    if (!points || points.length < 2) return;

    const fillOrder = typeof fill.order === 'number' ? fill.order : fillCurveIndex;
    fillGraphic.zIndex = baseCurveZ - 2 + Math.min(Math.max(fillOrder, 0), 99) * 0.01;
    fillGraphic.clear();

    const posColor = resolvePixiColor(fill.positiveColor ?? fill.color ?? curve.color);
    const negColor = resolvePixiColor(fill.negativeColor ?? fill.color ?? curve.color);
    const fillOpacity = fill.opacity ?? 0.15;

    if (fill.mode === 'between') {
        renderFillBetween(fillGraphic, viewport, track, curve, curveDataMap, canvasHeight, posColor, negColor, fillOpacity);
        return;
    }

    let boundaryX = fill.mode === 'right' ? track.width : 0;
    if (fill.mode === 'reference')
        boundaryX = valueToPixel(fill.referenceValue ?? 0, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed);

    if (fill.mode === 'reference') {
        buildRefSegments(points, boundaryX).forEach((seg) => {
            fillGraphic.beginFill(seg.positive ? posColor : negColor, fillOpacity);
            fillGraphic.moveTo(boundaryX, seg.pts[0].y);
            seg.pts.forEach((pt) => fillGraphic.lineTo(pt.x, pt.y));
            fillGraphic.lineTo(boundaryX, seg.pts[seg.pts.length - 1].y);
            fillGraphic.endFill();
        });
        fillGraphic.lineStyle(2, posColor, 0.6);
        fillGraphic.moveTo(boundaryX, HEADER_HEIGHT);
        fillGraphic.lineTo(boundaryX, canvasHeight);
    } else {
        fillGraphic.beginFill(posColor, fillOpacity);
        fillGraphic.moveTo(boundaryX, points[0].y);
        points.forEach((pt) => fillGraphic.lineTo(pt.x, pt.y));
        fillGraphic.lineTo(boundaryX, points[points.length - 1].y);
        fillGraphic.endFill();
    }
}

import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { valueToPixel } from './viewportUtils';
import { isInvalidSample, interpolateValueAtDepth } from './curveTrackUtils';
import type { CurveData, RenderTrack, ViewportState } from './types';
import type { Point } from './curveTrackUtils';
import { buildPolySegments, buildRefSegments } from './fillPolygonUtils';

export function renderCurveFills(
    container: PIXI.Container, track: RenderTrack, curveDataMap: Map<string, CurveData>,
    viewport: ViewportState, canvasHeight: number, fillGraphics: Map<string, PIXI.Graphics>,
    renderedPoints: Map<string, Point[]>, baseCurveZ: number,
): void {
    track.curves.forEach((curve) => {
        const fill = curve.fill;
        if (!fill || fill.mode === 'none') return;
        const points = renderedPoints.get(curve.instanceId);
        if (!points || points.length < 2) return;
        let fillGraphic = fillGraphics.get(curve.instanceId);
        if (!fillGraphic) { fillGraphic = new PIXI.Graphics(); container.addChild(fillGraphic); fillGraphics.set(curve.instanceId, fillGraphic); }
        fillGraphic.zIndex = baseCurveZ - 2 + Math.min(Math.max(typeof fill.order === 'number' ? fill.order : track.curves.indexOf(curve), 0), 99) * 0.01;
        fillGraphic.clear();
        const posColor = Number.parseInt((fill.positiveColor ?? fill.color ?? curve.color).replace('#', ''), 16);
        const negColor = Number.parseInt((fill.negativeColor ?? fill.color ?? curve.color).replace('#', ''), 16);
        const fillOpacity = fill.opacity ?? 0.15;
        if (fill.mode === 'between') renderBetweenFill(fillGraphic, curve, track, curveDataMap, viewport, canvasHeight, posColor, negColor, fillOpacity, fill);
        else renderBoundaryFill(fillGraphic, curve, track, points, fill, posColor, negColor, fillOpacity, canvasHeight);
    });
}

function renderBetweenFill(
    g: PIXI.Graphics, curve: RenderTrack['curves'][0], track: RenderTrack,
    curveDataMap: Map<string, CurveData>, viewport: ViewportState, canvasHeight: number,
    posColor: number, negColor: number, fillOpacity: number, fill: NonNullable<RenderTrack['curves'][0]['fill']>,
): void {
    const targetCurve = track.curves.find((c) => c.instanceId === fill.targetCurveId);
    const targetData = targetCurve ? curveDataMap.get(targetCurve.curveId) : null;
    const primaryData = curveDataMap.get(curve.curveId);
    if (!targetCurve || !targetData || !primaryData) return;
    const samples: Array<{ xP: number; xT: number; y: number }> = [];
    for (let i = 0; i < primaryData.depth.length; i++) {
        const depth = primaryData.depth[i], value = primaryData.value[i];
        if (isInvalidSample(value) || depth < viewport.depthFrom || depth > viewport.depthTo) continue;
        const targetValue = interpolateValueAtDepth(targetData.depth, targetData.value, depth);
        if (targetValue === null) continue;
        const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
        if (y < HEADER_HEIGHT || y > canvasHeight) continue;
        samples.push({ xP: valueToPixel(value as number, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed), xT: valueToPixel(targetValue as number, targetCurve.scaleMin, targetCurve.scaleMax, track.width, 0, targetCurve.scaleType, targetCurve.scaleReversed), y });
    }
    if (samples.length < 2) return;
    buildPolySegments(samples).forEach((seg) => {
        g.beginFill(seg.positive ? posColor : negColor, fillOpacity);
        g.moveTo(seg.pts[0].xA, seg.pts[0].y);
        for (let i = 1; i < seg.pts.length; i++) g.lineTo(seg.pts[i].xA, seg.pts[i].y);
        for (let i = seg.pts.length - 1; i >= 0; i--) g.lineTo(seg.pts[i].xB, seg.pts[i].y);
        g.endFill();
    });
}

function renderBoundaryFill(
    g: PIXI.Graphics, curve: RenderTrack['curves'][0], track: RenderTrack,
    points: Point[], fill: NonNullable<RenderTrack['curves'][0]['fill']>,
    posColor: number, negColor: number, fillOpacity: number, canvasHeight: number,
): void {
    let boundaryX = 0;
    if (fill.mode === 'right') { boundaryX = track.width; g.beginFill(posColor, fillOpacity); }
    else if (fill.mode === 'left') { boundaryX = 0; g.beginFill(posColor, fillOpacity); }
    else if (fill.mode === 'reference') {
        boundaryX = valueToPixel(fill.referenceValue ?? 0, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed);
        buildRefSegments(points, boundaryX).forEach((seg) => {
            g.beginFill(seg.positive ? posColor : negColor, fillOpacity);
            g.moveTo(boundaryX, seg.pts[0].y);
            seg.pts.forEach((pt) => g.lineTo(pt.x, pt.y));
            g.lineTo(boundaryX, seg.pts[seg.pts.length - 1].y);
            g.endFill();
        });
        g.lineStyle(2, posColor, 0.6).moveTo(boundaryX, HEADER_HEIGHT).lineTo(boundaryX, canvasHeight);
    } else {
        g.moveTo(boundaryX, points[0].y);
        points.forEach((pt) => g.lineTo(pt.x, pt.y));
        g.lineTo(boundaryX, points[points.length - 1].y);
        g.endFill();
    }
}

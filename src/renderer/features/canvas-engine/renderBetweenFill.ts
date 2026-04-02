import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { valueToPixel } from './viewportUtils';
import { isInvalidSample, interpolateValueAtDepth } from './curveTrackUtils';
import type { CurveData, RenderTrack, ViewportState } from './types';
import { buildPolySegments } from './buildPolySegments';

export function renderBetweenFill(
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

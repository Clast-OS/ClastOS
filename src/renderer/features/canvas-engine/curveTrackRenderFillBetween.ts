import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { isInvalidSample, interpolateValueAtDepth } from './curveTrackUtils';
import { valueToPixel } from './viewportUtils';
import type { PairedSample, PolySegment } from './curveTrackTypes';
import type { CurveData, RenderTrack, ViewportState } from './types';

export function renderFillBetween(
    fillGraphic: PIXI.Graphics,
    viewport: ViewportState,
    track: RenderTrack,
    curve: RenderTrack['curves'][number],
    curveDataMap: Map<string, CurveData>,
    canvasHeight: number,
    posColor: number,
    negColor: number,
    fillOpacity: number,
) {
    const targetId = curve.fill?.targetCurveId;
    const targetCurve = targetId ? track.curves.find((item) => item.instanceId === targetId) : null;
    const targetData = targetCurve ? curveDataMap.get(targetCurve.curveId) : null;
    const primaryData = curveDataMap.get(curve.curveId);
    if (!targetCurve || !targetData || !primaryData) return;

    const allSamples: PairedSample[] = [];

    for (let i = 0; i < primaryData.depth.length; i += 1) {
        const depth = primaryData.depth[i];
        const value = primaryData.value[i];
        if (isInvalidSample(value) || depth < viewport.depthFrom || depth > viewport.depthTo) continue;
        const targetValue = interpolateValueAtDepth(targetData.depth, targetData.value, depth);
        if (targetValue === null) continue;
        const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
        if (y < HEADER_HEIGHT || y > canvasHeight) continue;
        const xPrimary = valueToPixel(value as number, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed);
        const xTarget = valueToPixel(targetValue, targetCurve.scaleMin, targetCurve.scaleMax, track.width, 0, targetCurve.scaleType, targetCurve.scaleReversed);
        allSamples.push({ xPrimary, xTarget, y });
    }

    if (allSamples.length < 2) return;

    const polySegments: PolySegment[] = [];
    let currentSegment: PolySegment | null = null;

    for (let i = 0; i < allSamples.length; i++) {
        const s = allSamples[i];
        const diff = s.xPrimary - s.xTarget;
        const isPositive = diff >= 0;

        if (currentSegment === null) { currentSegment = { points: [{ xA: s.xPrimary, xB: s.xTarget, y: s.y }], positive: isPositive }; continue; }

        const prevS = allSamples[i - 1];
        const prevDiff = prevS.xPrimary - prevS.xTarget;
        const crossedOver = (prevDiff >= 0) !== (diff >= 0);

        if (crossedOver && Math.abs(prevDiff - diff) > 0.001) {
            const t = prevDiff / (prevDiff - diff);
            const crossY = prevS.y + t * (s.y - prevS.y);
            const crossX = prevS.xPrimary + t * (s.xPrimary - prevS.xPrimary);
            currentSegment.points.push({ xA: crossX, xB: crossX, y: crossY });
            polySegments.push(currentSegment);
            currentSegment = { points: [{ xA: crossX, xB: crossX, y: crossY }, { xA: s.xPrimary, xB: s.xTarget, y: s.y }], positive: isPositive };
        } else {
            currentSegment.points.push({ xA: s.xPrimary, xB: s.xTarget, y: s.y });
        }
    }

    if (currentSegment && currentSegment.points.length >= 2) polySegments.push(currentSegment);

    polySegments.forEach((seg) => {
        const fillColor = seg.positive ? posColor : negColor;
        fillGraphic.beginFill(fillColor, fillOpacity);
        fillGraphic.moveTo(seg.points[0].xA, seg.points[0].y);
        for (let i = 1; i < seg.points.length; i++) fillGraphic.lineTo(seg.points[i].xA, seg.points[i].y);
        for (let i = seg.points.length - 1; i >= 0; i--) fillGraphic.lineTo(seg.points[i].xB, seg.points[i].y);
        fillGraphic.endFill();
    });
}

import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { valueToPixel } from './viewportUtils';
import { gapThreshold } from './curveTrackUtils';
import type { CurveData, RenderTrack, ViewportState } from './types';
import type { Point } from './curveTrackUtils';

export function renderCurveLines(
    container: PIXI.Container,
    track: RenderTrack,
    curveDataMap: Map<string, CurveData>,
    viewport: ViewportState,
    canvasHeight: number,
    curveGraphics: Map<string, PIXI.Graphics>,
    selectedCurveInstanceId: string | null,
    selectedCurveInstanceIds: Set<string> | null,
    baseCurveZ: number,
): Map<string, Point[]> {
    const renderedPoints = new Map<string, Point[]>();
    track.curves.forEach((curve) => {
        const data = curveDataMap.get(curve.curveId);
        const color = Number.parseInt(curve.color.replace('#', ''), 16);
        const curveIndex = track.curves.indexOf(curve);
        let graphics = curveGraphics.get(curve.instanceId);
        if (!graphics) {
            graphics = new PIXI.Graphics();
            container.addChild(graphics);
            curveGraphics.set(curve.instanceId, graphics);
        }
        graphics.zIndex = baseCurveZ + curveIndex * 2 + 1;
        graphics.clear();
        if (!curve.visible || !data) return;
        const isCurveSelected = selectedCurveInstanceIds?.has(curve.instanceId) ?? curve.instanceId === selectedCurveInstanceId;
        graphics.lineStyle({ width: isCurveSelected ? curve.lineWidth + 1 : curve.lineWidth, color, alpha: curve.opacity, join: PIXI.LINE_JOIN.ROUND, cap: PIXI.LINE_CAP.ROUND });
        const points: Point[] = [];
        let started = false;
        let previousDepth: number | null = null;
        // Absent rows (computed curves skip depths where inputs were invalid)
        // must break the line just like null values do.
        const maxStep = gapThreshold(data.depth);
        for (let i = 0; i < data.depth.length; i += 1) {
            const depth = data.depth[i];
            const value = data.value[i];
            if (value === null || value === undefined || Number.isNaN(value) || value === -9999 || value === -999.25) { started = false; previousDepth = null; continue; }
            if (depth < viewport.depthFrom || depth > viewport.depthTo) { started = false; previousDepth = null; continue; }
            const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
            if (y < HEADER_HEIGHT || y > canvasHeight) { started = false; previousDepth = null; continue; }
            if (previousDepth !== null && depth - previousDepth > maxStep) started = false;
            const x = valueToPixel(value, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed);
            if (!started) { graphics.moveTo(x, y); started = true; } else graphics.lineTo(x, y);
            previousDepth = depth;
            points.push({ x, y });
        }
        renderedPoints.set(curve.instanceId, points);
    });
    return renderedPoints;
}

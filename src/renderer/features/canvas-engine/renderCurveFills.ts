import * as PIXI from 'pixi.js';
import type { CurveData, RenderTrack, ViewportState } from './types';
import type { Point } from './curveTrackUtils';
import { renderBetweenFill } from './renderBetweenFill';
import { renderBoundaryFill } from './renderBoundaryFill';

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

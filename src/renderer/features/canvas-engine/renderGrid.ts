import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { resolveGridInterval } from './curveTrackUtils';
import type { RenderTrack, ViewportState } from './types';

export function renderGrid(
    gridGraphics: PIXI.Graphics,
    track: RenderTrack,
    viewport: ViewportState,
    canvasHeight: number,
    isSelected: boolean,
): void {
    const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };
    const baseCurveZ = 10;
    const maxCurveZ = baseCurveZ + track.curves.length * 2 + 1;
    gridGraphics.zIndex = gridConfig.gridZOrder === 'above' ? maxCurveZ + 5 : baseCurveZ - 1;
    if (gridConfig.vertical !== 'none') {
        const scaleCurve = track.curves.find((curve) => Number.isFinite(curve.scaleMin) && Number.isFinite(curve.scaleMax)) ?? track.curves[0];
        const isLogScale = track.curves.some((curve) => curve.scaleType === 'log');
        let positions: number[] = [];
        if (gridConfig.vertical === 'minor') {
            positions = isLogScale && scaleCurve ? computeLogTicks(scaleCurve.scaleMin, scaleCurve.scaleMax, true) : [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
        } else if (gridConfig.vertical === 'custom') {
            const divisions = Math.max(2, Math.min(12, gridConfig.verticalDivisions ?? 4));
            positions = Array.from({ length: divisions - 1 }, (_, idx) => (idx + 1) / divisions);
        } else {
            positions = isLogScale && scaleCurve ? computeLogTicks(scaleCurve.scaleMin, scaleCurve.scaleMax, false) : [0.25, 0.5, 0.75];
        }
        if (scaleCurve?.scaleReversed) positions = positions.map((v) => 1 - v);
        gridGraphics.lineStyle(1, 0x1E2530, gridConfig.vertical === 'minor' ? 0.6 : 1);
        positions.forEach((position) => {
            const gridX = track.width * position;
            gridGraphics.moveTo(gridX, HEADER_HEIGHT).lineTo(gridX, canvasHeight);
        });
    }
    if (gridConfig.horizontal) {
        const interval = gridConfig.horizontalInterval && Number.isFinite(gridConfig.horizontalInterval) ? gridConfig.horizontalInterval : resolveGridInterval(viewport.pixelsPerUnit);
        let depth = Math.ceil(viewport.depthFrom / interval) * interval;
        while (depth <= viewport.depthTo) {
            const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
            if (y > HEADER_HEIGHT && y < canvasHeight) {
                gridGraphics.lineStyle(1, 0x1E2530, 0.65);
                gridGraphics.moveTo(0, y).lineTo(track.width, y);
            }
            depth += interval;
        }
    }
    gridGraphics.lineStyle(1, 0x233042, 1);
    gridGraphics.moveTo(track.width, HEADER_HEIGHT).lineTo(track.width, canvasHeight);
    if (isSelected) {
        gridGraphics.lineStyle(1, 0x3B82F6, 0.45);
        gridGraphics.drawRect(0, HEADER_HEIGHT, track.width, canvasHeight - HEADER_HEIGHT);
    }
}

function computeLogTicks(scaleMin: number, scaleMax: number, minor: boolean): number[] {
    const logMin = Math.log10(Math.max(scaleMin, 1e-6));
    const logMax = Math.log10(Math.max(scaleMax, 1e-6));
    const minExp = Math.floor(logMin);
    const maxExp = Math.ceil(logMax);
    const ticks: number[] = [];
    for (let exp = minExp; exp <= maxExp; exp += 1) {
        const mults = minor ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [1];
        for (const mult of mults) {
            const value = mult * Math.pow(10, exp);
            const logValue = Math.log10(value);
            const ratio = (logValue - logMin) / (logMax - logMin);
            if (ratio > 0 && ratio < 1) ticks.push(ratio);
        }
    }
    return ticks.length > 0 ? ticks : minor ? [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9] : [0.25, 0.5, 0.75];
}

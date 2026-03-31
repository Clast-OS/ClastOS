import * as PIXI from 'pixi.js';
import type { CrossplotConfig } from '../crossplot/types';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { xToPixel, yToPixel } from './crossplotCoordTransform';
import { hexToTint, getTicks } from './crossplotUtils';

export function drawGridLines(
    gg: PIXI.Graphics, ag: PIXI.Graphics,
    bounds: PlotBounds, vp: ViewportRange, cfg: CrossplotConfig,
): void {
    const gridLines = cfg.gridLines || 10;
    const xTicks = getTicks(vp.xMin, vp.xMax, cfg.xLog, gridLines);
    const yTicks = getTicks(vp.yMin, vp.yMax, cfg.yLog, gridLines);
    const gridColor = hexToTint(cfg.gridColor || '#334155');
    const gridType = cfg.gridType || 'solid';
    if (gridType === 'none') return;
    gg.lineStyle({ width: cfg.gridWidth || 1, color: gridColor, alpha: 0.3 });
    xTicks.forEach((tick) => {
        const px = xToPixel(tick, vp, cfg.xLog, cfg.xReversed ?? false, bounds);
        if (gridType === 'solid') { gg.moveTo(px, bounds.y).lineTo(px, bounds.y + bounds.height); }
        else { drawDashed(gg, px, bounds.y, px, bounds.y + bounds.height, gridType); }
        ag.moveTo(px, bounds.y + bounds.height).lineTo(px, bounds.y + bounds.height + 2);
    });
    yTicks.forEach((tick) => {
        const py = yToPixel(tick, vp, cfg.yLog, cfg.yReversed ?? false, bounds);
        if (gridType === 'solid') { gg.moveTo(bounds.x, py).lineTo(bounds.x + bounds.width, py); }
        else { drawDashed(gg, bounds.x, py, bounds.x + bounds.width, py, gridType); }
        ag.moveTo(bounds.x, py).lineTo(bounds.x - 2, py);
    });
}

function drawDashed(g: PIXI.Graphics, x1: number, y1: number, x2: number, y2: number, type: string): void {
    const dash = type === 'dashed' ? 10 : 2;
    const gap = type === 'dashed' ? 5 : 2;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const steps = Math.floor(len / (dash + gap));
    for (let i = 0; i < steps; i++) {
        const t1 = (i * (dash + gap)) / len;
        const t2 = Math.min((i * (dash + gap) + dash) / len, 1);
        g.moveTo(x1 + dx * t1, y1 + dy * t1);
        g.lineTo(x1 + dx * t2, y1 + dy * t2);
    }
}

export function drawTickLabels(
    ag: PIXI.Graphics, bounds: PlotBounds, vp: ViewportRange,
    cfg: CrossplotConfig, colors: { tickLabel: number },
): void {
    const gridLines = cfg.gridLines || 10;
    getTicks(vp.xMin, vp.xMax, cfg.xLog, gridLines).forEach((tick) => {
        const px = xToPixel(tick, vp, cfg.xLog, cfg.xReversed ?? false, bounds);
        const label = new PIXI.Text(formatTick(tick), { fontFamily: 'JetBrains Mono', fontSize: 10, fill: colors.tickLabel });
        label.x = px - label.width / 2;
        label.y = bounds.y + bounds.height + 4;
        ag.addChild(label);
    });
    getTicks(vp.yMin, vp.yMax, cfg.yLog, gridLines).forEach((tick) => {
        const py = yToPixel(tick, vp, cfg.yLog, cfg.yReversed ?? false, bounds);
        const label = new PIXI.Text(formatTick(tick), { fontFamily: 'JetBrains Mono', fontSize: 10, fill: colors.tickLabel });
        label.x = bounds.x - label.width - 6;
        label.y = py - label.height / 2;
        ag.addChild(label);
    });
}

function formatTick(tick: number): string {
    return Number.isInteger(tick) ? tick.toString() : parseFloat(tick.toPrecision(4)).toString();
}

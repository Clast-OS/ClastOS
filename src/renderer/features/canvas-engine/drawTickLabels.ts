import * as PIXI from 'pixi.js';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';
import type { CrossplotConfig } from '../crossplot/types';
import { xToPixel, yToPixel } from './crossplotCoordTransform';
import { getTicks } from './crossplotUtils';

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

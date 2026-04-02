import * as PIXI from 'pixi.js';
import { hexToTint } from './crossplotUtils';
import type { MineralLine } from '../crossplot/types';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { xToPixel, yToPixel } from './crossplotCoordTransform';

export function drawMineralLines(
    g: PIXI.Graphics, lines: MineralLine[],
    vp: ViewportRange, bounds: PlotBounds,
    cfg: { xLog: boolean; yLog: boolean; xReversed?: boolean; yReversed?: boolean },
): void {
    g.clear();
    lines.forEach((line) => {
        if (line.points.length < 2) return;
        g.lineStyle({ width: 2, color: hexToTint(line.color), alpha: 0.8 });
        line.points.forEach((pt, i) => {
            const px = xToPixel(pt.x, vp, cfg.xLog, cfg.xReversed ?? false, bounds);
            const py = yToPixel(pt.y, vp, cfg.yLog, cfg.yReversed ?? false, bounds);
            if (i === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
        });
    });
}

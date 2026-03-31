import * as PIXI from 'pixi.js';
import { hexToTint } from './crossplotUtils';
import type { MineralLine, CrossplotTrendline } from '../crossplot/types';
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

export function drawTrendlines(
    g: PIXI.Graphics, trendlines: CrossplotTrendline[],
    vp: ViewportRange, bounds: PlotBounds,
    cfg: { xLog: boolean; yLog: boolean; xReversed?: boolean; yReversed?: boolean },
): void {
    g.clear();
    trendlines.forEach((tl) => {
        if (!tl.visible || !tl.curvePoints) return;
        const color = hexToTint(tl.color);
        if (tl.ciUpper && tl.ciLower) drawCIBand(g, tl.ciUpper, tl.ciLower, color, 0.12, vp, bounds, cfg);
        g.lineStyle({ width: 2, color, alpha: 0.9 });
        tl.curvePoints.forEach((pt, i) => {
            const px = xToPixel(pt.x, vp, cfg.xLog, cfg.xReversed ?? false, bounds);
            const py = yToPixel(pt.y, vp, cfg.yLog, cfg.yReversed ?? false, bounds);
            if (i === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
        });
    });
}

function drawCIBand(
    g: PIXI.Graphics, upper: { x: number; y: number }[], lower: { x: number; y: number }[],
    color: number, alpha: number, vp: ViewportRange, bounds: PlotBounds,
    cfg: { xLog: boolean; yLog: boolean; xReversed?: boolean; yReversed?: boolean },
): void {
    const pts = [
        ...upper.map((p) => ({ x: xToPixel(p.x, vp, cfg.xLog, cfg.xReversed ?? false, bounds), y: yToPixel(p.y, vp, cfg.yLog, cfg.yReversed ?? false, bounds) })),
        ...[...lower].reverse().map((p) => ({ x: xToPixel(p.x, vp, cfg.xLog, cfg.xReversed ?? false, bounds), y: yToPixel(p.y, vp, cfg.yLog, cfg.yReversed ?? false, bounds) })),
    ];
    g.beginFill(color, alpha);
    g.drawPolygon(pts.flatMap((p) => [p.x, p.y]));
    g.endFill();
}

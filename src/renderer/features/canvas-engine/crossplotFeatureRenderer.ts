import * as PIXI from 'pixi.js';
import type { MineralLine, CrossplotTrendline } from '../crossplot/types';
import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';
import { xToPixel, yToPixel } from './crossplotCoords';
import { hexToTint } from './crossplotUtils';
import type { CrossplotConfig } from '../crossplot/types';

export function drawMineralLines(
    mineralGraphics: PIXI.Graphics,
    lines: MineralLine[],
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): void {
    mineralGraphics.clear();
    lines.forEach(line => {
        if (line.points.length < 2) return;
        mineralGraphics.lineStyle({ width: 2, color: hexToTint(line.color), alpha: 0.8 });
        line.points.forEach((point, index) => {
            const px = xToPixel(point.x, viewport, config, plotBounds);
            const py = yToPixel(point.y, viewport, config, plotBounds);
            if (index === 0) mineralGraphics.moveTo(px, py);
            else mineralGraphics.lineTo(px, py);
        });
    });
}

export function drawCIBand(
    trendlineGraphics: PIXI.Graphics,
    upper: { x: number; y: number }[],
    lower: { x: number; y: number }[],
    color: number,
    alpha: number,
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): void {
    const points = [
        ...upper.map(p => ({ x: xToPixel(p.x, viewport, config, plotBounds), y: yToPixel(p.y, viewport, config, plotBounds) })),
        ...[...lower].reverse().map(p => ({ x: xToPixel(p.x, viewport, config, plotBounds), y: yToPixel(p.y, viewport, config, plotBounds) })),
    ];
    trendlineGraphics.beginFill(color, alpha);
    trendlineGraphics.drawPolygon(points.flatMap(p => [p.x, p.y]));
    trendlineGraphics.endFill();
}

export function drawTrendlines(
    trendlineGraphics: PIXI.Graphics,
    trendlines: CrossplotTrendline[],
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): void {
    trendlineGraphics.clear();
    trendlines.forEach(trendline => {
        if (!trendline.visible || !trendline.curvePoints) return;
        const color = hexToTint(trendline.color);
        if (trendline.ciUpper && trendline.ciLower) {
            drawCIBand(trendlineGraphics, trendline.ciUpper, trendline.ciLower, color, 0.12, viewport, config, plotBounds);
        }
        trendlineGraphics.lineStyle({ width: 2, color, alpha: 0.9 });
        trendline.curvePoints.forEach((point, index) => {
            const px = xToPixel(point.x, viewport, config, plotBounds);
            const py = yToPixel(point.y, viewport, config, plotBounds);
            if (index === 0) trendlineGraphics.moveTo(px, py);
            else trendlineGraphics.lineTo(px, py);
        });
    });
}

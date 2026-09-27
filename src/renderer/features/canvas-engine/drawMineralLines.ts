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
    g.removeChildren();
    lines.forEach((line) => {
        if (line.points.length < 2) return;
        g.lineStyle({ width: 2, color: hexToTint(line.color), alpha: 0.8 });
        line.points.forEach((pt, i) => {
            const px = xToPixel(pt.x, vp, cfg.xLog, cfg.xReversed ?? false, bounds);
            const py = yToPixel(pt.y, vp, cfg.yLog, cfg.yReversed ?? false, bounds);
            if (i === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
        });
        drawLineLabel(g, line, vp, bounds, cfg);
    });
}

function drawLineLabel(
    g: PIXI.Graphics,
    line: MineralLine,
    vp: ViewportRange,
    bounds: PlotBounds,
    cfg: { xLog: boolean; yLog: boolean; xReversed?: boolean; yReversed?: boolean },
) {
    if (!line.label || line.points.length < 2) return;
    const labelIndex = Math.max(0, Math.min(line.points.length - 1, Math.round((line.labelAt ?? 0.7) * (line.points.length - 1))));
    const point = line.points[labelIndex];
    const px = xToPixel(point.x, vp, cfg.xLog, cfg.xReversed ?? false, bounds);
    const py = yToPixel(point.y, vp, cfg.yLog, cfg.yReversed ?? false, bounds);
    if (!Number.isFinite(px) || !Number.isFinite(py)) return;
    if (px < bounds.x || px > bounds.x + bounds.width || py < bounds.y || py > bounds.y + bounds.height) return;
    const text = new PIXI.Text(line.label, {
        // Template colors may be theme tokens: Pixi cannot parse var().
        fill: hexToTint(line.color),
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
        fontWeight: '600',
        stroke: '#0F1117',
        strokeThickness: 3,
    });
    text.anchor.set(0.5, 1.1);
    text.position.set(px, py);
    g.addChild(text);
}

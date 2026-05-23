import * as PIXI from 'pixi.js';
import type { CrossplotConfig } from '../crossplot/types';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { drawGridLines } from './crossplotGridDraw';
import { drawTickLabels } from './crossplotGridDraw';
import { getThemeColors } from './crossplotUtils';

export function drawAxes(
    gridGraphics: PIXI.Graphics,
    axisGraphics: PIXI.Graphics,
    plotBounds: PlotBounds,
    viewport: ViewportRange,
    config: CrossplotConfig,
    app: PIXI.Application,
): void {
    const colors = getThemeColors(config.lightMode ?? false);
    app.renderer.background.color = colors.background;
    gridGraphics.clear();
    axisGraphics.clear();
    axisGraphics.removeChildren();
    const { x, y, width, height } = plotBounds;
    axisGraphics.lineStyle({ width: 1, color: colors.axis, alpha: 0.7 });
    axisGraphics.drawRect(x, y, width, height);
    drawGridLines(gridGraphics, axisGraphics, plotBounds, viewport, config);
    drawTickLabels(axisGraphics, plotBounds, viewport, config, colors);
    drawAxisTitles(axisGraphics, plotBounds, config, colors);
}

function drawAxisTitles(
    ag: PIXI.Graphics, bounds: PlotBounds,
    cfg: CrossplotConfig, colors: { title: number },
): void {
    if (cfg.xCurve) {
        const unit = cfg.xCurve.curveName === 'NEU' ? 'V/V' : (cfg.xCurve.curveName === 'DEN' ? 'G/CC' : 'UNIT');
        const title = new PIXI.Text(`${cfg.xCurve.curveName} (${unit})`.toUpperCase(), {
            fontFamily: 'Inter', fontSize: 11, fontWeight: '600', fill: colors.title, letterSpacing: 1,
        });
        title.x = bounds.x + bounds.width / 2 - title.width / 2;
        title.y = bounds.y + bounds.height + 35;
        ag.addChild(title);
    }
    if (cfg.yCurve) {
        const unit = cfg.yCurve.curveName === 'DEN' ? 'G/CC' : (cfg.yCurve.curveName === 'NEU' ? 'V/V' : 'UNIT');
        const title = new PIXI.Text(`${cfg.yCurve.curveName} (${unit})`.toUpperCase(), {
            fontFamily: 'Inter', fontSize: 11, fontWeight: '600', fill: colors.title, letterSpacing: 1,
        });
        title.rotation = -Math.PI / 2;
        title.x = bounds.x - 45;
        title.y = bounds.y + bounds.height / 2 + title.width / 2;
        ag.addChild(title);
    }
}

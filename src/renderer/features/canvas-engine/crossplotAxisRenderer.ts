import * as PIXI from 'pixi.js';
import type { CrossplotConfig } from '../crossplot/types';
import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';
import { xToPixel, yToPixel } from './crossplotCoords';
import { hexToTint, drawDashedLine, getThemeColors, getTicks } from './crossplotUtils';

export function drawAxes(
    axisGraphics: PIXI.Graphics,
    gridGraphics: PIXI.Graphics,
    app: PIXI.Application,
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): void {
    const colors = getThemeColors(config.lightMode ?? false);
    app.renderer.background.color = colors.background;

    gridGraphics.clear();
    axisGraphics.clear();
    axisGraphics.removeChildren();

    const { x, y, width, height } = plotBounds;
    axisGraphics.lineStyle({ width: 1, color: colors.axis, alpha: 0.7 });
    axisGraphics.drawRect(x, y, width, height);

    const gridLines = config.gridLines || 10;
    const xTicks = getTicks(viewport.xMin, viewport.xMax, config.xLog, gridLines);
    const yTicks = getTicks(viewport.yMin, viewport.yMax, config.yLog, gridLines);

    const gridColor = hexToTint(config.gridColor || '#334155');
    const gridOpacity = 0.3;
    const gridWidth = config.gridWidth || 1;
    const gridType = config.gridType || 'solid';

    if (gridType !== 'none') {
        gridGraphics.lineStyle({ width: gridWidth, color: gridColor, alpha: gridOpacity });
        xTicks.forEach((tick) => {
            const px = xToPixel(tick, viewport, config, plotBounds);
            if (gridType === 'solid') {
                gridGraphics.moveTo(px, y); gridGraphics.lineTo(px, y + height);
            } else {
                const dash = gridType === 'dashed' ? 10 : 2;
                const gap = gridType === 'dashed' ? 5 : 2;
                drawDashedLine(gridGraphics, px, y, px, y + height, dash, gap);
            }
            axisGraphics.moveTo(px, y + height); axisGraphics.lineTo(px, y + height + 2);
        });
        yTicks.forEach((tick) => {
            const py = yToPixel(tick, viewport, config, plotBounds);
            if (gridType === 'solid') {
                gridGraphics.moveTo(x, py); gridGraphics.lineTo(x + width, py);
            } else {
                const dash = gridType === 'dashed' ? 10 : 2;
                const gap = gridType === 'dashed' ? 5 : 2;
                drawDashedLine(gridGraphics, x, py, x + width, py, dash, gap);
            }
            axisGraphics.moveTo(x, py); axisGraphics.lineTo(x - 2, py);
        });
    }

    xTicks.forEach((tick) => {
        const px = xToPixel(tick, viewport, config, plotBounds);
        const textStr = Number.isInteger(tick) ? tick.toString() : parseFloat(tick.toPrecision(4)).toString();
        const label = new PIXI.Text(textStr, { fontFamily: 'JetBrains Mono', fontSize: 10, fill: colors.tickLabel });
        label.x = px - label.width / 2; label.y = y + height + 4;
        axisGraphics.addChild(label);
    });

    yTicks.forEach((tick) => {
        const py = yToPixel(tick, viewport, config, plotBounds);
        const textStr = Number.isInteger(tick) ? tick.toString() : parseFloat(tick.toPrecision(4)).toString();
        const label = new PIXI.Text(textStr, { fontFamily: 'JetBrains Mono', fontSize: 10, fill: colors.tickLabel });
        label.x = x - label.width - 6; label.y = py - label.height / 2;
        axisGraphics.addChild(label);
    });

    if (config.xCurve) {
        const unit = config.xCurve.curveName === 'NEU' ? 'V/V' : (config.xCurve.curveName === 'DEN' ? 'G/CC' : 'UNIT');
        const xTitle = new PIXI.Text(`${config.xCurve.curveName} (${unit})`.toUpperCase(), {
            fontFamily: 'Inter', fontSize: 11, fontWeight: '600', fill: colors.title, letterSpacing: 1,
        });
        xTitle.x = x + width / 2 - xTitle.width / 2; xTitle.y = y + height + 35;
        axisGraphics.addChild(xTitle);
    }

    if (config.yCurve) {
        const unit = config.yCurve.curveName === 'DEN' ? 'G/CC' : (config.yCurve.curveName === 'NEU' ? 'V/V' : 'UNIT');
        const yTitle = new PIXI.Text(`${config.yCurve.curveName} (${unit})`.toUpperCase(), {
            fontFamily: 'Inter', fontSize: 11, fontWeight: '600', fill: colors.title, letterSpacing: 1,
        });
        yTitle.rotation = -Math.PI / 2;
        yTitle.x = x - 45; yTitle.y = y + height / 2 + yTitle.width / 2;
        axisGraphics.addChild(yTitle);
    }
}

import type { CrossplotConfig } from '../crossplot/types';
import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';

export function xToPixel(
    value: number,
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): number {
    const { xMin, xMax } = viewport;
    const logScale = config.xLog;
    const min = logScale ? Math.log10(Math.max(xMin, 1e-6)) : xMin;
    const max = logScale ? Math.log10(Math.max(xMax, 1e-6)) : xMax;
    const v = logScale ? Math.log10(Math.max(value, 1e-6)) : value;
    const ratio = (v - min) / (max - min || 1);
    const adjusted = config.xReversed ? 1 - ratio : ratio;
    return plotBounds.x + adjusted * plotBounds.width;
}

export function yToPixel(
    value: number,
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): number {
    const { yMin, yMax } = viewport;
    const logScale = config.yLog;
    const min = logScale ? Math.log10(Math.max(yMin, 1e-6)) : yMin;
    const max = logScale ? Math.log10(Math.max(yMax, 1e-6)) : yMax;
    const v = logScale ? Math.log10(Math.max(value, 1e-6)) : value;
    const ratio = (v - min) / (max - min || 1);
    const adjusted = config.yReversed ? ratio : 1 - ratio;
    return plotBounds.y + adjusted * plotBounds.height;
}

export function pixelToX(
    pixel: number,
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): number {
    const { xMin, xMax } = viewport;
    const ratio = (pixel - plotBounds.x) / plotBounds.width;
    const adjusted = config.xReversed ? 1 - ratio : ratio;
    if (config.xLog) {
        const minLog = Math.log10(Math.max(xMin, 1e-6));
        const maxLog = Math.log10(Math.max(xMax, 1e-6));
        return Math.pow(10, minLog + adjusted * (maxLog - minLog));
    }
    return xMin + adjusted * (xMax - xMin);
}

export function pixelToY(
    pixel: number,
    viewport: ViewportRange,
    config: CrossplotConfig,
    plotBounds: PlotBounds,
): number {
    const { yMin, yMax } = viewport;
    const ratio = (pixel - plotBounds.y) / plotBounds.height;
    const adjusted = config.yReversed ? ratio : 1 - ratio;
    if (config.yLog) {
        const minLog = Math.log10(Math.max(yMin, 1e-6));
        const maxLog = Math.log10(Math.max(yMax, 1e-6));
        return Math.pow(10, minLog + adjusted * (maxLog - minLog));
    }
    return yMin + adjusted * (yMax - yMin);
}

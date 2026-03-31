import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';

export function pixelToX(pixel: number, vp: ViewportRange, log: boolean, reversed: boolean, bounds: PlotBounds): number {
    const ratio = reversed ? 1 - (pixel - bounds.x) / bounds.width : (pixel - bounds.x) / bounds.width;
    if (log) { const min = Math.log10(Math.max(vp.xMin, 1e-6)), max = Math.log10(Math.max(vp.xMax, 1e-6)); return Math.pow(10, min + ratio * (max - min)); }
    return vp.xMin + ratio * (vp.xMax - vp.xMin);
}

export function pixelToY(pixel: number, vp: ViewportRange, log: boolean, reversed: boolean, bounds: PlotBounds): number {
    const ratio = reversed ? (pixel - bounds.y) / bounds.height : 1 - (pixel - bounds.y) / bounds.height;
    if (log) { const min = Math.log10(Math.max(vp.yMin, 1e-6)), max = Math.log10(Math.max(vp.yMax, 1e-6)); return Math.pow(10, min + ratio * (max - min)); }
    return vp.yMin + ratio * (vp.yMax - vp.yMin);
}

export function xToPixel(value: number, vp: ViewportRange, log: boolean, reversed: boolean, bounds: PlotBounds): number {
    const min = log ? Math.log10(Math.max(vp.xMin, 1e-6)) : vp.xMin;
    const max = log ? Math.log10(Math.max(vp.xMax, 1e-6)) : vp.xMax;
    const v = log ? Math.log10(Math.max(value, 1e-6)) : value;
    const ratio = (v - min) / (max - min || 1);
    return bounds.x + (reversed ? 1 - ratio : ratio) * bounds.width;
}

export function yToPixel(value: number, vp: ViewportRange, log: boolean, reversed: boolean, bounds: PlotBounds): number {
    const min = log ? Math.log10(Math.max(vp.yMin, 1e-6)) : vp.yMin;
    const max = log ? Math.log10(Math.max(vp.yMax, 1e-6)) : vp.yMax;
    const v = log ? Math.log10(Math.max(value, 1e-6)) : value;
    const ratio = (v - min) / (max - min || 1);
    return bounds.y + (reversed ? ratio : 1 - ratio) * bounds.height;
}

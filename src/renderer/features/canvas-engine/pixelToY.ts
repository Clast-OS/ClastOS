import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';

export function pixelToY(pixel: number, vp: ViewportRange, log: boolean, reversed: boolean, bounds: PlotBounds): number {
    const ratio = reversed ? (pixel - bounds.y) / bounds.height : 1 - (pixel - bounds.y) / bounds.height;
    if (log) { const min = Math.log10(Math.max(vp.yMin, 1e-6)), max = Math.log10(Math.max(vp.yMax, 1e-6)); return Math.pow(10, min + ratio * (max - min)); }
    return vp.yMin + ratio * (vp.yMax - vp.yMin);
}

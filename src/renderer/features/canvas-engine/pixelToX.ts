import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';

export function pixelToX(pixel: number, vp: ViewportRange, log: boolean, reversed: boolean, bounds: PlotBounds): number {
    const ratio = reversed ? 1 - (pixel - bounds.x) / bounds.width : (pixel - bounds.x) / bounds.width;
    if (log) { const min = Math.log10(Math.max(vp.xMin, 1e-6)), max = Math.log10(Math.max(vp.xMax, 1e-6)); return Math.pow(10, min + ratio * (max - min)); }
    return vp.xMin + ratio * (vp.xMax - vp.xMin);
}

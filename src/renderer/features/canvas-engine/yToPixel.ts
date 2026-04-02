import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';

export function yToPixel(value: number, vp: ViewportRange, log: boolean, reversed: boolean, bounds: PlotBounds): number {
    const min = log ? Math.log10(Math.max(vp.yMin, 1e-6)) : vp.yMin;
    const max = log ? Math.log10(Math.max(vp.yMax, 1e-6)) : vp.yMax;
    const v = log ? Math.log10(Math.max(value, 1e-6)) : value;
    const ratio = (v - min) / (max - min || 1);
    return bounds.y + (reversed ? ratio : 1 - ratio) * bounds.height;
}

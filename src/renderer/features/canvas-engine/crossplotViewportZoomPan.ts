import type { ViewportRange } from './crossplotEngineTypes';
import type { CrossplotConfig } from '../crossplot/types';

export function zoomAxis(
    viewport: ViewportRange,
    config: CrossplotConfig,
    axis: 'x' | 'y',
    center: number,
    factor: number,
): void {
    const isLog = axis === 'x' ? config.xLog : config.yLog;
    const minKey = (axis === 'x' ? 'xMin' : 'yMin') as keyof ViewportRange;
    const maxKey = (axis === 'x' ? 'xMax' : 'yMax') as keyof ViewportRange;
    const min = viewport[minKey];
    const max = viewport[maxKey];
    const nr = isLog
        ? (Math.log10(Math.max(max, 1e-6)) - Math.log10(Math.max(min, 1e-6))) * factor
        : (max - min) * factor;
    const lc = isLog ? Math.log10(Math.max(center, 1e-6)) : center;
    const lMin = isLog ? Math.log10(Math.max(min, 1e-6)) : min;
    const lMax = isLog ? Math.log10(Math.max(max, 1e-6)) : max;
    const ratio = (lc - lMin) / (lMax - lMin || 1);
    const newMin = isLog ? Math.pow(10, lc - ratio * nr) : center - ratio * nr;
    const newMax = isLog ? Math.pow(10, lc + (1 - ratio) * nr) : center + (1 - ratio) * nr;
    (viewport as unknown as Record<string, number>)[minKey] = newMin;
    (viewport as unknown as Record<string, number>)[maxKey] = newMax;
}

export function panAxis(
    viewport: ViewportRange,
    config: CrossplotConfig,
    axis: 'x' | 'y',
    delta: number,
    size: number,
): void {
    const isLog = axis === 'x' ? config.xLog : config.yLog;
    const isRev = axis === 'x' ? config.xReversed : config.yReversed;
    const minKey = (axis === 'x' ? 'xMin' : 'yMin') as keyof ViewportRange;
    const maxKey = (axis === 'x' ? 'xMax' : 'yMax') as keyof ViewportRange;
    const min = viewport[minKey];
    const max = viewport[maxKey];
    // Pixel delta: positive = right/down, negative = left/up
    // For pan: drag right should increase x values, drag up should increase y values
    const dir = axis === 'x' ? (isRev ? -1 : 1) : (isRev ? 1 : -1);
    if (isLog) {
        const lMin = Math.log10(Math.max(min, 1e-6));
        const lMax = Math.log10(Math.max(max, 1e-6));
        const shift = (delta / size) * (lMax - lMin) * dir;
        (viewport as unknown as Record<string, number>)[minKey] = Math.pow(10, lMin + shift);
        (viewport as unknown as Record<string, number>)[maxKey] = Math.pow(10, lMax + shift);
    } else {
        const shift = (delta / size) * (max - min) * dir;
        (viewport as unknown as Record<string, number>)[minKey] = min + shift;
        (viewport as unknown as Record<string, number>)[maxKey] = max + shift;
    }
}

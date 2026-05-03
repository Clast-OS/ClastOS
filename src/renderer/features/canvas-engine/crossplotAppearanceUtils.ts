import type { CrossplotConfig, CrossplotPoint } from '../crossplot/types';
import { hexToTint, interpolateColor } from './crossplotColorUtils';

export function getFilterColor(point: CrossplotPoint, filterColorMap: Map<string, string>): string | null {
    let color: string | null = null;
    point.matched_filters.forEach((filterId) => {
        const match = filterColorMap.get(filterId);
        if (match) {
            color = match;
        }
    });
    return color;
}

export function resolvePointAppearance(
    point: CrossplotPoint,
    wellColor: string,
    filterColor: string | null,
    groupColor: string | null,
    config: CrossplotConfig,
    depthRange: { min: number; max: number } | null,
    cRange: { min: number; max: number } | null,
): { tint: number; alpha: number } {
    const filteredAlpha = (config.filteredOpacity ?? 10) / 100;
    let alpha = point.passes_filters ? 1 : filteredAlpha;
    let color = wellColor;

    if (groupColor) {
        color = groupColor;
    } else if (filterColor) {
        color = filterColor;
    } else if (config.colorBy === 'depth') {
        const min = depthRange?.min ?? point.depth;
        const max = depthRange?.max ?? point.depth;
        const t = max === min ? 0 : (point.depth - min) / (max - min);
        color = interpolateColor('var(--color-accentColor)', 'var(--color-error)', t);
    } else if (config.colorBy === 'curve' && cRange && point.c !== null) {
        const min = config.colorMin ?? cRange.min ?? 0;
        const max = config.colorMax ?? cRange.max ?? 1;
        const t = max === min ? 0 : (point.c - min) / (max - min);
        color = interpolateColor('var(--color-accentColor)', 'var(--color-error)', Math.min(Math.max(t, 0), 1));
        if (point.c < min || point.c > max) {
            alpha = filteredAlpha;
        }
    } else if (config.colorBy === 'quality') {
        color = point.passes_filters ? 'var(--color-success)' : 'var(--color-warning)';
    }

    return { tint: hexToTint(color), alpha };
}

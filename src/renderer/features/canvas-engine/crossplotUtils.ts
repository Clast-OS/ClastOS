import type * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotPoint } from '../crossplot/types';

/** Convert hex color string to PIXI tint number */
export function hexToTint(hex: string): number {
    return parseInt(hex.replace('#', ''), 16);
}

/** Parse hex color string to RGB components */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const value = hex.replace('#', '');
    return {
        r: parseInt(value.substring(0, 2), 16),
        g: parseInt(value.substring(2, 4), 16),
        b: parseInt(value.substring(4, 6), 16),
    };
}

/** Linearly interpolate between two hex colors */
export function interpolateColor(start: string, end: string, t: number): string {
    const s = hexToRgb(start);
    const e = hexToRgb(end);
    const r = Math.round(s.r + (e.r - s.r) * t);
    const g = Math.round(s.g + (e.g - s.g) * t);
    const b = Math.round(s.b + (e.b - s.b) * t);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
        .toString(16)
        .padStart(2, '0')}`;
}

/** Ray-casting point-in-polygon test */
export function isPointInPolygon(point: { x: number; y: number }, vs: { x: number; y: number }[]): boolean {
    let inside = false;
    for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
        const xi = vs[i].x, yi = vs[i].y;
        const xj = vs[j].x, yj = vs[j].y;
        const intersect = ((yi > point.y) !== (yj > point.y))
            && (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

/** Draw a dashed line on a PIXI Graphics object */
export function drawDashedLine(g: PIXI.Graphics, x1: number, y1: number, x2: number, y2: number, dash: number, gap: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const normalX = dx / len;
    const normalY = dy / len;
    let progress = 0;
    while (progress < len) {
        const d = Math.min(dash, len - progress);
        g.moveTo(x1 + progress * normalX, y1 + progress * normalY);
        g.lineTo(x1 + (progress + d) * normalX, y1 + (progress + d) * normalY);
        progress += dash + gap;
    }
}

/** Get theme colors based on light/dark mode */
export function getThemeColors(lightMode: boolean) {
    return {
        background: lightMode ? 0xF8FAFC : 0x0F1117,
        axis: lightMode ? 0xCBD5E1 : 0x1E2A38,
        tickLabel: lightMode ? 0x475569 : 0xCBD5E1,
        title: lightMode ? 0x1E293B : 0xE2E8F0,
    };
}

/** Generate nice tick values for an axis (linear or log scale) */
export function getTicks(min: number, max: number, logScale: boolean, maxTicks: number = 10): number[] {
    if (logScale) {
        const ticks: number[] = [];
        const minValue = Math.max(min, 0.2);
        const maxValue = Math.max(max, 0.2);
        const minDecade = Math.floor(Math.log10(minValue));
        const maxDecade = Math.ceil(Math.log10(maxValue));
        for (let decade = minDecade; decade <= maxDecade; decade += 1) {
            const base = Math.pow(10, decade);
            [0.2, 1, 10].forEach((scale) => {
                const value = scale * base;
                if (value >= min && value <= max) {
                    ticks.push(value);
                }
            });
        }
        return ticks;
    }
    const range = max - min;
    if (range <= 0) {
        return [min];
    }

    const tickSpacing = range / maxTicks;
    const magnitude = Math.pow(10, Math.floor(Math.log10(tickSpacing)));
    const residual = tickSpacing / magnitude;
    let niceStep;
    if (residual > 5) niceStep = 10 * magnitude;
    else if (residual > 2) niceStep = 5 * magnitude;
    else if (residual > 1) niceStep = 2 * magnitude;
    else niceStep = magnitude;

    const niceMin = Math.ceil(min / niceStep) * niceStep;
    const niceMax = Math.floor(max / niceStep) * niceStep;

    const ticks: number[] = [];
    for (let t = niceMin; t <= niceMax + 1e-9; t += niceStep) {
        ticks.push(t);
    }

    if (ticks.length === 0) return [min, max];
    return ticks;
}

/** Evaluate client-side filters on crossplot points (mutates passes_filters) */
export function evaluateLocalFilters(
    points: CrossplotPoint[],
    config: CrossplotConfig,
): void {
    const filters = config.filters.filter((f) => f.enabled);
    if (filters.length === 0) {
        points.forEach((p) => { p.passes_filters = true; });
        return;
    }

    const xCurveId = config.xCurve?.curveId;
    const yCurveId = config.yCurve?.curveId;
    const cCurveId = config.colorCurve?.curveId;

    points.forEach((point) => {
        let passes = true;

        for (const filter of filters) {
            if (filter.type === 'curve_expression') {
                const filterCurveId = filter.expressionCurveId;

                let val: number | null = null;
                if (filterCurveId === xCurveId) val = point.x;
                else if (filterCurveId === yCurveId) val = point.y;
                else if (filterCurveId === cCurveId) val = point.c;

                if (val !== null) {
                    const conditions = filter.conditions || [];
                    let filterMatched = true;

                    for (const cond of conditions) {
                        const { operator, value, value2 } = cond;
                        let condPass = false;

                        if (operator === '<') condPass = val < value;
                        else if (operator === '>') condPass = val > value;
                        else if (operator === '=') condPass = Math.abs(val - value) < 1e-6;
                        else if (operator === '<=') condPass = val <= value;
                        else if (operator === '>=') condPass = val >= value;
                        else if (operator === 'between' && value2 !== undefined) {
                            condPass = val >= value && val <= value2;
                        }

                        if (!condPass) {
                            filterMatched = false;
                            break;
                        }
                    }

                    if (!filterMatched) {
                        passes = false;
                        break;
                    }
                } else {
                    if (!point.matched_filters.includes(filter.filterId)) {
                        passes = false;
                        break;
                    }
                }
            } else {
                if (!point.matched_filters.includes(filter.filterId)) {
                    passes = false;
                    break;
                }
            }
        }

        point.passes_filters = passes;
    });
}

/** Get the filter color for a point based on matched filters */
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

/** Resolve point tint and alpha based on filters, groups, color-by mode */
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
        color = interpolateColor('#3B82F6', '#EF4444', t);
    } else if (config.colorBy === 'curve' && cRange && point.c !== null) {
        const min = config.colorMin ?? cRange.min ?? 0;
        const max = config.colorMax ?? cRange.max ?? 1;
        const t = max === min ? 0 : (point.c - min) / (max - min);
        color = interpolateColor('#3B82F6', '#EF4444', Math.min(Math.max(t, 0), 1));
        if (point.c < min || point.c > max) {
            alpha = filteredAlpha;
        }
    } else if (config.colorBy === 'quality') {
        color = point.passes_filters ? '#10B981' : '#F59E0B';
    }

    return { tint: hexToTint(color), alpha };
}

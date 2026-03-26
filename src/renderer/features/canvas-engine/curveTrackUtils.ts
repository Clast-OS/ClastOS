import * as PIXI from 'pixi.js';
import type { TrackHeaderTemplate } from './models';

export const TRACK_TITLE_HEIGHT = 18;
export const CURVE_HIT_DISTANCE = 8;

export const isInvalidSample = (value: number | null | undefined) =>
    value === null
    || value === undefined
    || Number.isNaN(value)
    || value === -9999
    || value === -999.25;

export const interpolateValueAtDepth = (
    depths: number[],
    values: Array<number | null | undefined>,
    targetDepth: number,
): number | null => {
    if (depths.length === 0) {
        return null;
    }
    const ascending = depths[0] <= depths[depths.length - 1];
    const minDepth = ascending ? depths[0] : depths[depths.length - 1];
    const maxDepth = ascending ? depths[depths.length - 1] : depths[0];
    if (targetDepth < minDepth || targetDepth > maxDepth) {
        return null;
    }

    let low = 0;
    let high = depths.length - 1;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const midDepth = depths[mid];
        if (midDepth === targetDepth) {
            const exact = values[mid];
            return isInvalidSample(exact) ? null : (exact as number);
        }
        const goRight = ascending ? midDepth < targetDepth : midDepth > targetDepth;
        if (goRight) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    const lowerIndex = Math.max(0, Math.min(high, depths.length - 1));
    const upperIndex = Math.max(0, Math.min(low, depths.length - 1));
    if (lowerIndex === upperIndex) {
        const exact = values[lowerIndex];
        return isInvalidSample(exact) ? null : (exact as number);
    }

    const lowerValue = values[lowerIndex];
    const upperValue = values[upperIndex];
    if (isInvalidSample(lowerValue) || isInvalidSample(upperValue)) {
        return null;
    }

    const lowerDepth = depths[lowerIndex];
    const upperDepth = depths[upperIndex];
    const span = upperDepth - lowerDepth;
    if (span === 0) {
        return lowerValue as number;
    }
    const t = (targetDepth - lowerDepth) / span;
    return (lowerValue as number) + t * ((upperValue as number) - (lowerValue as number));
};

export interface HeaderTemplateConfig {
    rowStart: number;
    rowHeight: number;
    showLiveValue: boolean;
    showBadges: boolean;
}

export const HEADER_TEMPLATES: Record<TrackHeaderTemplate, HeaderTemplateConfig> = {
    classic: {
        rowStart: 22,
        rowHeight: 28,
        showLiveValue: true,
        showBadges: true,
    },
    compact: {
        rowStart: 22,
        rowHeight: 24,
        showLiveValue: true,
        showBadges: true,
    },
};

export interface Point {
    x: number;
    y: number;
}

export const valueStyle = new PIXI.TextStyle({
    fontFamily: 'JetBrains Mono',
    fontSize: 10,
    fill: 0xE2E8F0,
});

export const panelStyle = new PIXI.TextStyle({
    fontFamily: 'Inter',
    fontSize: 9,
    fontWeight: '600',
    fill: 0x64748B,
    letterSpacing: 1.2,
});

export const createCurveLabelStyle = (color: number, fontSize?: number, fontWeight?: string, fontStyle?: string) => new PIXI.TextStyle({
    fontFamily: 'Inter',
    fontSize: fontSize ?? 11,
    fontWeight: (fontWeight ?? '600') as PIXI.TextStyleFontWeight,
    fontStyle: (fontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
    fill: color,
});

export const createCurveMonoStyle = (color: number) => new PIXI.TextStyle({
    fontFamily: 'JetBrains Mono',
    fontSize: 9,
    fill: color,
});

export const formatScaleValue = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '-';
    }

    if (Math.abs(value) >= 100) {
        return value.toFixed(0);
    }

    if (Math.abs(value) >= 10) {
        return value.toFixed(1);
    }

    return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};

export const formatLiveValue = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '-';
    }

    if (Math.abs(value) >= 100) {
        return value.toFixed(1);
    }

    return value.toFixed(2);
};

export const resolveGridInterval = (pixelsPerUnit: number): number => {
    if (pixelsPerUnit > 10) return 1;
    if (pixelsPerUnit > 1) return 10;
    if (pixelsPerUnit > 0.1) return 100;
    return 1000;
};

export const isBrightColor = (color: number): boolean => {
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance > 0.6;
};

export const readableTextColor = (color: number): number => (isBrightColor(color) ? 0x0F172A : 0xE2E8F0);

export const distanceToSegment = (point: Point, start: Point, end: Point): number => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;

    if (dx === 0 && dy === 0) {
        return Math.hypot(point.x - start.x, point.y - start.y);
    }

    const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)));
    const projectionX = start.x + t * dx;
    const projectionY = start.y + t * dy;

    return Math.hypot(point.x - projectionX, point.y - projectionY);
};

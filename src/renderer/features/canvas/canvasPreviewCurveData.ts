import type { CurveData } from '../canvas-engine/models';

export const CANVAS_PREVIEW_CURVE_DATA_EVENT = 'clastos:canvas-preview-curve-data';

export interface CanvasPreviewCurveData {
    curveId: string;
    curveName: string;
    unit: string;
    depth: number[];
    value: Array<number | null>;
    qualityFlags?: number[];
    depthFrom?: number | null;
    depthTo?: number | null;
    minValue?: number | null;
    maxValue?: number | null;
    nullCount?: number | null;
    pointCount?: number | null;
}

const cache = new Map<string, CurveData>();

export function publishCanvasPreviewCurveData(data: CanvasPreviewCurveData) {
    const curveData = normalizePreviewCurveData(data);
    if (!curveData) return;
    cache.set(curveData.curveId, curveData);
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent(CANVAS_PREVIEW_CURVE_DATA_EVENT, { detail: curveData }));
    }
}

export function getCanvasPreviewCurveData(curveId: string) {
    return cache.get(curveId) ?? null;
}

function normalizePreviewCurveData(data: CanvasPreviewCurveData): CurveData | null {
    if (!data.curveId || !Array.isArray(data.depth) || !Array.isArray(data.value)) return null;
    const pairs = data.depth.slice(0, Math.min(data.depth.length, data.value.length)).flatMap((depthValue, index) =>
        Number.isFinite(depthValue)
            ? [{ depth: depthValue, value: data.value[index] }]
            : [],
    );
    if (pairs.length === 0) return null;
    const depth = pairs.map((item) => item.depth);
    const values = pairs.map((item) =>
        typeof item.value === 'number' && Number.isFinite(item.value) ? item.value : null,
    );
    const finiteValues = values.filter((value): value is number => value != null);
    const minValue = numeric(data.minValue) ?? (finiteValues.length ? Math.min(...finiteValues) : null);
    const maxValue = numeric(data.maxValue) ?? (finiteValues.length ? Math.max(...finiteValues) : null);
    return {
        curveId: data.curveId,
        curveName: data.curveName || data.curveId,
        unit: data.unit,
        depthFrom: numeric(data.depthFrom) ?? Math.min(...depth),
        depthTo: numeric(data.depthTo) ?? Math.max(...depth),
        depth,
        value: values,
        qualityFlags: Array.isArray(data.qualityFlags) && data.qualityFlags.length >= depth.length
            ? data.qualityFlags.slice(0, depth.length)
            : depth.map(() => 0),
        minValue,
        maxValue,
        nullCount: Math.max(0, numeric(data.nullCount) ?? values.filter((value) => value == null).length),
        pointCount: Math.max(0, numeric(data.pointCount) ?? depth.length),
    };
}

function numeric(value: unknown) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

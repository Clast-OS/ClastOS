import type { CurveData, CurveOnTrack, CanvasDocument } from '../../canvas-engine/models';

interface UseCurveFillParams {
    activeCanvasId: string | null;
    activeCanvas: CanvasDocument | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>;
    fillOrderSeedRef: React.MutableRefObject<number>;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: any) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setError: (msg: string) => void;
}

export function mixHex(left: string, right: string, weight = 0.5) {
    const normalize = (value: string) => value.replace('#', '').padStart(6, '0').slice(0, 6);
    const leftHex = normalize(left);
    const rightHex = normalize(right);
    const l = {
        r: Number.parseInt(leftHex.slice(0, 2), 16),
        g: Number.parseInt(leftHex.slice(2, 4), 16),
        b: Number.parseInt(leftHex.slice(4, 6), 16),
    };
    const r = {
        r: Number.parseInt(rightHex.slice(0, 2), 16),
        g: Number.parseInt(rightHex.slice(2, 4), 16),
        b: Number.parseInt(rightHex.slice(4, 6), 16),
    };
    const blend = (a: number, b: number) => Math.round(a * (1 - weight) + b * weight);
    const toHex = (value: number) => value.toString(16).padStart(2, '0');
    return `#${toHex(blend(l.r, r.r))}${toHex(blend(l.g, r.g))}${toHex(blend(l.b, r.b))}`;
}

export function resolveReferenceValue(curve: CurveOnTrack) {
    if (Number.isFinite(curve.fill?.referenceValue ?? NaN)) {
        return curve.fill?.referenceValue as number;
    }
    const zeroInRange = curve.scaleMin <= 0 && curve.scaleMax >= 0;
    return zeroInRange
        ? 0
        : curve.scaleMin + (curve.scaleMax - curve.scaleMin) / 2;
}

export function resolveReferenceFillDefaults(curve: CurveOnTrack) {
    const fallbackNegative = mixHex(curve.color, '#0F172A', 0.6);
    return {
        color: curve.fill?.color ?? curve.color,
        positiveColor: curve.fill?.positiveColor ?? curve.color,
        negativeColor: curve.fill?.negativeColor ?? fallbackNegative,
        opacity: curve.fill?.opacity ?? 0.2,
    };
}

export function pixelToCurveValue(x: number, curve: CurveOnTrack, trackWidth: number) {
    let normalized = Math.max(0, Math.min(1, x / trackWidth));
    if (curve.scaleReversed) {
        normalized = 1 - normalized;
    }
    if (curve.scaleType === 'log') {
        const logMin = Math.log10(Math.max(curve.scaleMin, 1e-6));
        const logMax = Math.log10(Math.max(curve.scaleMax, 1e-6));
        const logValue = logMin + normalized * (logMax - logMin);
        return Math.pow(10, logValue);
    }
    return curve.scaleMin + normalized * (curve.scaleMax - curve.scaleMin);
}

export function useCurveFill({
    activeCanvasId,
    activeCanvas,
    activeDepthRange,
    curveDataMapRef,
    fillOrderSeedRef,
    updateCurveProperties,
    updatePrimaryViewport,
    setError,
}: UseCurveFillParams) {
    const computeCurveMedian = (curve: CurveOnTrack) => {
        const data = curveDataMapRef.current.get(curve.curveId);
        if (!data || data.value.length === 0) {
            return null;
        }
        const values: number[] = [];
        const total = data.value.length;
        const step = total > 4000 ? Math.ceil(total / 4000) : 1;
        for (let i = 0; i < total; i += step) {
            const value = data.value[i];
            if (
                value === null
                || value === undefined
                || Number.isNaN(value)
                || value === -9999
                || value === -999.25
            ) {
                continue;
            }
            values.push(value);
        }
        if (values.length === 0) {
            return null;
        }
        values.sort((a, b) => a - b);
        const mid = Math.floor(values.length / 2);
        if (values.length % 2 === 0) {
            return (values[mid - 1] + values[mid]) / 2;
        }
        return values[mid];
    };

    const resolveFillOrder = (curve: CurveOnTrack) => (
        curve.fill?.order ?? fillOrderSeedRef.current++
    );

    const applyReferenceBaseline = (context: { panelId: string; trackId: string; curve: CurveOnTrack }) => {
        if (!activeCanvasId) {
            return;
        }
        const medianValue = computeCurveMedian(context.curve);
        const referenceValue = medianValue ?? resolveReferenceValue(context.curve);
        const fillDefaults = resolveReferenceFillDefaults(context.curve);
        updateCurveProperties(activeCanvasId, context.panelId, context.trackId, context.curve.instanceId, {
            fill: {
                mode: 'reference',
                referenceValue,
                ...fillDefaults,
                order: resolveFillOrder(context.curve),
            },
        });
    };

    const zoomWithFactor = (factor: number) => {
        if (!activeCanvas) {
            return;
        }
        const visibleSpan = activeCanvas.masterViewport.depthTo - activeCanvas.masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        const fullSpan = fullDepthTo - fullDepthFrom;
        const nextSpan = Math.min(Math.max(visibleSpan * factor, 10), fullSpan);
        const center = activeCanvas.masterViewport.depthFrom + visibleSpan / 2;
        let nextFrom = center - nextSpan / 2;
        nextFrom = Math.max(fullDepthFrom, Math.min(nextFrom, fullDepthTo - nextSpan));
        updatePrimaryViewport(nextFrom, nextFrom + nextSpan);
    };

    const applyCurveFill = (
        context: { panelId: string; trackId: string; curve: CurveOnTrack },
        mode: 'left' | 'right' | 'reference' | 'none',
    ) => {
        if (!activeCanvasId) {
            return;
        }
        const referenceValue = mode === 'reference' ? resolveReferenceValue(context.curve) : undefined;
        const fillDefaults = resolveReferenceFillDefaults(context.curve);
        updateCurveProperties(activeCanvasId, context.panelId, context.trackId, context.curve.instanceId, {
            fill: mode === 'none'
                ? { mode: 'none' }
                : {
                    mode,
                    referenceValue,
                    ...fillDefaults,
                    order: resolveFillOrder(context.curve),
                },
        });
    };

    const applyBetweenFill = (contexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>) => {
        if (!activeCanvasId || contexts.length < 2) {
            return;
        }
        const [primary, secondary] = contexts;
        if (primary.trackId !== secondary.trackId) {
            setError('Curves must be on the same track to shade between them.');
            return;
        }
        updateCurveProperties(activeCanvasId, primary.panelId, primary.trackId, primary.curve.instanceId, {
            fill: {
                mode: 'between',
                targetCurveId: secondary.curve.instanceId,
                color: primary.curve.color,
                positiveColor: primary.curve.color,
                negativeColor: secondary.curve.color,
                opacity: primary.curve.fill?.opacity ?? 0.2,
                order: resolveFillOrder(primary.curve),
            },
        });
    };

    return {
        resolveFillOrder,
        applyReferenceBaseline,
        zoomWithFactor,
        applyCurveFill,
        applyBetweenFill,
    };
}

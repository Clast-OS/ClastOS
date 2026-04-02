import type { CurveOnTrack } from '../../../canvas-engine/models';
import { resolveReferenceValue, resolveReferenceFillDefaults } from './fillHelpers';
import type { UseCurveFillParams } from './types';

export function useCurveFillLogic({
    activeCanvasId, activeCanvas, activeDepthRange, curveDataMapRef,
    fillOrderSeedRef, updateCurveProperties, updatePrimaryViewport, setError,
}: UseCurveFillParams) {
    const computeCurveMedian = (curve: CurveOnTrack) => {
        const data = curveDataMapRef.current.get(curve.curveId);
        if (!data || data.value.length === 0) return null;
        const values: number[] = [];
        const total = data.value.length;
        const step = total > 4000 ? Math.ceil(total / 4000) : 1;
        for (let i = 0; i < total; i += step) {
            const v = data.value[i];
            if (v === null || v === undefined || Number.isNaN(v) || v === -9999 || v === -999.25) continue;
            values.push(v);
        }
        if (values.length === 0) return null;
        values.sort((a, b) => a - b);
        const mid = Math.floor(values.length / 2);
        return values.length % 2 === 0 ? (values[mid - 1] + values[mid]) / 2 : values[mid];
    };

    const resolveFillOrder = (curve: CurveOnTrack) => curve.fill?.order ?? fillOrderSeedRef.current++;

    const applyReferenceBaseline = (ctx: { panelId: string; trackId: string; curve: CurveOnTrack }) => {
        if (!activeCanvasId) return;
        const median = computeCurveMedian(ctx.curve);
        const ref = median ?? resolveReferenceValue(ctx.curve);
        updateCurveProperties(activeCanvasId, ctx.panelId, ctx.trackId, ctx.curve.instanceId, {
            fill: { mode: 'reference', referenceValue: ref, ...resolveReferenceFillDefaults(ctx.curve), order: resolveFillOrder(ctx.curve) },
        });
    };

    const zoomWithFactor = (factor: number) => {
        if (!activeCanvas) return;
        const span = activeCanvas.masterViewport.depthTo - activeCanvas.masterViewport.depthFrom;
        const fFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const fTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        const nextSpan = Math.min(Math.max(span * factor, 10), fTo - fFrom);
        const center = activeCanvas.masterViewport.depthFrom + span / 2;
        const nextFrom = Math.max(fFrom, Math.min(center - nextSpan / 2, fTo - nextSpan));
        updatePrimaryViewport(nextFrom, nextFrom + nextSpan);
    };

    const applyCurveFill = (ctx: { panelId: string; trackId: string; curve: CurveOnTrack }, mode: 'left' | 'right' | 'reference' | 'none') => {
        if (!activeCanvasId) return;
        const ref = mode === 'reference' ? resolveReferenceValue(ctx.curve) : undefined;
        updateCurveProperties(activeCanvasId, ctx.panelId, ctx.trackId, ctx.curve.instanceId, {
            fill: mode === 'none' ? { mode: 'none' } : { mode, referenceValue: ref, ...resolveReferenceFillDefaults(ctx.curve), order: resolveFillOrder(ctx.curve) },
        });
    };

    const applyBetweenFill = (ctxs: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>) => {
        if (!activeCanvasId || ctxs.length < 2) return;
        const [p, s] = ctxs;
        if (p.trackId !== s.trackId) { setError('Curves must be on the same track to shade between them.'); return; }
        updateCurveProperties(activeCanvasId, p.panelId, p.trackId, p.curve.instanceId, {
            fill: { mode: 'between', targetCurveId: s.curve.instanceId, color: p.curve.color, positiveColor: p.curve.color, negativeColor: s.curve.color, opacity: p.curve.fill?.opacity ?? 0.2, order: resolveFillOrder(p.curve) },
        });
    };

    return { resolveFillOrder, applyReferenceBaseline, zoomWithFactor, applyCurveFill, applyBetweenFill };
}

import type { CanvasDocument } from '../../canvas-engine/models';

type CurveCtx = CanvasDocument['panels'][number]['tracks'][number]['curves'][number];

interface UseContextMenuHandlersDatasetParams {
    activeCanvas: CanvasDocument | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CurveCtx }>;
    selectedCurvePairForBetween: Array<{ panelId: string; trackId: string; curve: CurveCtx }> | null;
    toggleCrosshair: () => void;
    zoomWithFactor: (factor: number) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    applyCurveFill: (ctx: { panelId: string; trackId: string; curve: CurveCtx }, side: 'left' | 'right') => void;
    applyReferenceBaseline: (ctx: { panelId: string; trackId: string; curve: CurveCtx }) => void;
    applyBetweenFill: (pair: Array<{ panelId: string; trackId: string; curve: CurveCtx }>) => void;
    clearCanvasContextMenu: () => void;
}

export function useContextMenuHandlersDataset(
    params: UseContextMenuHandlersDatasetParams,
) {
    const {
        activeCanvas, activeDepthRange, selectedCurveContexts,
        selectedCurvePairForBetween, toggleCrosshair, zoomWithFactor,
        updatePrimaryViewport, applyCurveFill, applyReferenceBaseline,
        applyBetweenFill, clearCanvasContextMenu,
    } = params;

    const onToggleCrosshair = () => toggleCrosshair();
    const onZoomIn = () => zoomWithFactor(0.8);
    const onZoomOut = () => zoomWithFactor(1.25);

    const onResetZoom = () => {
        if (!activeCanvas) return;
        const f = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const t = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        updatePrimaryViewport(f, t);
    };

    const ctx = selectedCurveContexts.length === 1 ? selectedCurveContexts[0] : null;
    const onShadeLeft = ctx ? () => applyCurveFill(ctx, 'left') : undefined;
    const onShadeRight = ctx ? () => applyCurveFill(ctx, 'right') : undefined;
    const onSetBaseline = ctx ? () => applyReferenceBaseline(ctx) : undefined;
    const onShadeBetween = selectedCurvePairForBetween
        ? () => applyBetweenFill(selectedCurvePairForBetween)
        : undefined;

    return {
        onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom,
        onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween,
        onClose: clearCanvasContextMenu,
    };
}

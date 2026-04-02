import { useCallback, useEffect } from 'react';
import type { CanvasDocument } from '../../../canvas-engine/models';

interface Params {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    plottedDepthRange: { depthFrom: number; depthTo: number } | null;
    updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
}

export function useViewportClamp({ activeCanvas, activeCanvasId, plottedDepthRange, updatePanelViewport }: Params) {
    const updatePrimaryViewport = useCallback((depthFrom: number, depthTo: number) => {
        if (!activeCanvas) return;
        const primaryPanel = activeCanvas.panels[0];
        if (!primaryPanel) return;
        updatePanelViewport(activeCanvas.canvasId, primaryPanel.panelId, { depthFrom, depthTo });
    }, [activeCanvas, updatePanelViewport]);

    useEffect(() => {
        if (!activeCanvas || !activeCanvasId || !plottedDepthRange) return;
        const currentFrom = activeCanvas.masterViewport.depthFrom;
        const currentTo = activeCanvas.masterViewport.depthTo;
        const fullFrom = plottedDepthRange.depthFrom;
        const fullTo = plottedDepthRange.depthTo;
        const fullSpan = Math.max(fullTo - fullFrom, 1);
        const currentSpan = Math.max(currentTo - currentFrom, 1);
        const nextSpan = Math.min(currentSpan, fullSpan);
        if (currentFrom < fullFrom || currentTo > fullTo || !Number.isFinite(currentFrom) || !Number.isFinite(currentTo)) {
            const maxDepthFrom = Math.max(fullFrom, fullTo - nextSpan);
            const nextFrom = Math.min(Math.max(currentFrom, fullFrom), maxDepthFrom);
            updatePrimaryViewport(nextFrom, nextFrom + nextSpan);
        }
    }, [activeCanvas, activeCanvasId, plottedDepthRange, updatePrimaryViewport]);

    return { updatePrimaryViewport };
}

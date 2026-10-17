import { useCallback, useEffect, useRef } from 'react';
import type { CanvasDocument } from '../../../canvas-engine/models';

interface Params {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    fullDepthRange: { depthFrom: number; depthTo: number } | null;
    updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
}

export function useViewportClamp({ activeCanvas, activeCanvasId, fullDepthRange, updatePanelViewport }: Params) {
    const updatePrimaryViewport = useCallback((depthFrom: number, depthTo: number) => {
        if (!activeCanvas) return;
        const primaryPanel = activeCanvas.panels[0];
        if (!primaryPanel) return;
        updatePanelViewport(activeCanvas.canvasId, primaryPanel.panelId, { depthFrom, depthTo });
    }, [activeCanvas, updatePanelViewport]);
    const lastFittedRangeRef = useRef<{ canvasId: string; depthFrom: number; depthTo: number } | null>(null);

    useEffect(() => {
        if (!activeCanvas || !activeCanvasId || !fullDepthRange) return;
        const fullFrom = fullDepthRange.depthFrom;
        const fullTo = fullDepthRange.depthTo;
        if (!Number.isFinite(fullFrom) || !Number.isFinite(fullTo) || fullTo <= fullFrom) return;
        const currentFrom = activeCanvas.masterViewport.depthFrom;
        const currentTo = activeCanvas.masterViewport.depthTo;
        const currentFinite = Number.isFinite(currentFrom) && Number.isFinite(currentTo);
        const coversFullRange = currentFinite && currentFrom <= fullFrom && currentTo >= fullTo;

        const previousRange = lastFittedRangeRef.current;
        const dataRangeChanged = !previousRange
            || previousRange.canvasId !== activeCanvasId
            || previousRange.depthFrom !== fullFrom
            || previousRange.depthTo !== fullTo;
        lastFittedRangeRef.current = { canvasId: activeCanvasId, depthFrom: fullFrom, depthTo: fullTo };

        if (!currentFinite) {
            updatePrimaryViewport(fullFrom, fullTo);
            return;
        }
        if (dataRangeChanged && !coversFullRange) {
            // The data changed or extends beyond the viewport (e.g. a shifted dataset
            // reaches deeper than the original reference). Render the full depth range
            // of the shallowest-to-deepest dataset under the well: Fit must not be required.
            updatePrimaryViewport(fullFrom, fullTo);
            return;
        }
        if (currentFrom < fullFrom || currentTo > fullTo) {
            // Keep a user-panned/zoomed viewport inside the data range.
            const fullSpan = Math.max(fullTo - fullFrom, 1);
            const currentSpan = Math.max(currentTo - currentFrom, 1);
            const nextSpan = Math.min(currentSpan, fullSpan);
            const maxDepthFrom = Math.max(fullFrom, fullTo - nextSpan);
            const nextFrom = Math.min(Math.max(currentFrom, fullFrom), maxDepthFrom);
            updatePrimaryViewport(nextFrom, nextFrom + nextSpan);
        }
    }, [activeCanvas, activeCanvasId, fullDepthRange, updatePrimaryViewport]);

    return { updatePrimaryViewport };
}

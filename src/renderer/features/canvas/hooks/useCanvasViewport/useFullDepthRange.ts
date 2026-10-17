import { useMemo } from 'react';
import type { MutableRefObject } from 'react';
import type { CanvasDocument } from '../../../canvas-engine/models';

interface Params {
    activeCanvas: CanvasDocument | null;
    curveDataVersion: number;
    plottedDepthRange: { depthFrom: number; depthTo: number } | null;
    wellDepthRangeByWellRef: MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>;
}

/**
 * Full depth range the canvas must render: the union of the plotted curve data
 * and every dataset under the wells shown on the canvas (well depth ranges come
 * from /wells/{id}/depth-range, which spans all active datasets). The canvas
 * auto-fits to this range so the shallowest-to-deepest data is always visible
 * without a manual Fit.
 */
export function useFullDepthRange({ activeCanvas, curveDataVersion, plottedDepthRange, wellDepthRangeByWellRef }: Params) {
    return useMemo(() => {
        if (!activeCanvas) return plottedDepthRange;
        let minDepth = plottedDepthRange ? plottedDepthRange.depthFrom : Number.POSITIVE_INFINITY;
        let maxDepth = plottedDepthRange ? plottedDepthRange.depthTo : Number.NEGATIVE_INFINITY;
        const wellIds = new Set<string>();
        activeCanvas.panels.forEach((panel) => panel.tracks.forEach((track) => track.curves.forEach((curve) => {
            if (curve.wellId) wellIds.add(curve.wellId);
        })));
        wellIds.forEach((wellId) => {
            const range = wellDepthRangeByWellRef.current[wellId];
            if (!range) return;
            if (Number.isFinite(range.depthFrom)) minDepth = Math.min(minDepth, range.depthFrom);
            if (Number.isFinite(range.depthTo)) maxDepth = Math.max(maxDepth, range.depthTo);
        });
        if (!Number.isFinite(minDepth) || !Number.isFinite(maxDepth) || minDepth >= maxDepth) return plottedDepthRange;
        return { depthFrom: minDepth, depthTo: maxDepth };
    }, [activeCanvas, curveDataVersion, plottedDepthRange, wellDepthRangeByWellRef]);
}

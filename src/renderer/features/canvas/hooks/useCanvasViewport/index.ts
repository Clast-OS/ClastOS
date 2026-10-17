import type { CanvasDocument, CurveData } from '../../../canvas-engine/models';
import type { MutableRefObject } from 'react';
import { usePrimaryWell } from './usePrimaryWell';
import { usePlottedDepthRange } from './usePlottedDepthRange';
import { useFullDepthRange } from './useFullDepthRange';
import { useViewportClamp } from './useViewportClamp';

interface UseCanvasViewportParams {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    activeWellId: string | null;
    curveDataMapRef: MutableRefObject<Map<string, CurveData>>;
    curveDataVersion: number;
    wellDepthRangeByWellRef: MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>;
    updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
}

export function useCanvasViewport({
    activeCanvas, activeCanvasId, activeWellId, curveDataMapRef,
    curveDataVersion, wellDepthRangeByWellRef, updatePanelViewport,
}: UseCanvasViewportParams) {
    const { primaryWellId, primaryWellName } = usePrimaryWell({ activeCanvas, activeWellId });
    const plottedDepthRange = usePlottedDepthRange({ activeCanvas, curveDataMapRef, curveDataVersion });
    const fullDepthRange = useFullDepthRange({
        activeCanvas, curveDataVersion, plottedDepthRange, wellDepthRangeByWellRef,
    });
    const activeDepthRange = fullDepthRange
        ?? (primaryWellId ? wellDepthRangeByWellRef.current[primaryWellId] ?? null : null);
    const { updatePrimaryViewport } = useViewportClamp({
        activeCanvas, activeCanvasId, fullDepthRange, updatePanelViewport,
    });

    return { primaryWellId, primaryWellName, plottedDepthRange, activeDepthRange, updatePrimaryViewport };
}

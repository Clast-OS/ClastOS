import { useMemo } from 'react';
import type { MutableRefObject } from 'react';
import type { CanvasDocument, CurveData } from '../../../canvas-engine/models';

interface UseCanvasViewportParams {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    activeWellId: string | null;
    curveDataMapRef: MutableRefObject<Map<string, CurveData>>;
    curveDataVersion: number;
    wellDepthRangeByWellRef: MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>;
    updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
}

export function usePrimaryWell({
    activeCanvas, activeWellId,
}: Pick<UseCanvasViewportParams, 'activeCanvas' | 'activeWellId'>) {
    const primaryWellId = useMemo(() => {
        if (activeWellId) return activeWellId;
        if (!activeCanvas) return null;
        for (const panel of activeCanvas.panels) {
            for (const track of panel.tracks) {
                const curve = track.curves[0];
                if (curve) return curve.wellId;
            }
        }
        return null;
    }, [activeCanvas, activeWellId]);

    const primaryWellName = useMemo(() => {
        if (activeCanvas && activeWellId) {
            for (const panel of activeCanvas.panels) {
                for (const track of panel.tracks) {
                    const curve = track.curves.find((item: any) => item.wellId === activeWellId);
                    if (curve) return curve.wellName;
                }
            }
        }
        return null;
    }, [activeCanvas, activeWellId]);

    return { primaryWellId, primaryWellName };
}

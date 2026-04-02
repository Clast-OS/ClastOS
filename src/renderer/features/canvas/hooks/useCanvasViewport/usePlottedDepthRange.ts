import { useMemo } from 'react';
import type { MutableRefObject } from 'react';
import type { CanvasDocument, CurveData } from '../../../canvas-engine/models';

interface Params {
    activeCanvas: CanvasDocument | null;
    curveDataMapRef: MutableRefObject<Map<string, CurveData>>;
    curveDataVersion: number;
}

export function usePlottedDepthRange({ activeCanvas, curveDataMapRef, curveDataVersion }: Params) {
    return useMemo(() => {
        if (!activeCanvas) return null;
        let minDepth = Number.POSITIVE_INFINITY;
        let maxDepth = Number.NEGATIVE_INFINITY;
        activeCanvas.panels.forEach((panel: any) => {
            panel.tracks.forEach((track: any) => {
                track.curves.forEach((curve: any) => {
                    const data = curveDataMapRef.current.get(curve.curveId);
                    if (!data) return;
                    if (Number.isFinite(data.depthFrom) && Number.isFinite(data.depthTo) && data.depthFrom <= data.depthTo) {
                        minDepth = Math.min(minDepth, data.depthFrom);
                        maxDepth = Math.max(maxDepth, data.depthTo);
                        return;
                    }
                    for (let i = 0; i < data.depth.length; i += 1) {
                        const d = data.depth[i];
                        if (!Number.isFinite(d)) continue;
                        minDepth = Math.min(minDepth, d);
                        maxDepth = Math.max(maxDepth, d);
                    }
                });
            });
        });
        if (!Number.isFinite(minDepth) || !Number.isFinite(maxDepth)) return null;
        if (minDepth === maxDepth) return { depthFrom: minDepth - 1, depthTo: maxDepth + 1 };
        return { depthFrom: minDepth, depthTo: maxDepth };
    }, [activeCanvas, curveDataVersion]);
}

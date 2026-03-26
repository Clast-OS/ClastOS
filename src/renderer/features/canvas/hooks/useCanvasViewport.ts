import { useCallback, useEffect, useMemo } from 'react';
import type { MutableRefObject } from 'react';
import type { CanvasDocument, CurveData } from '../../canvas-engine/models';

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
    activeCanvas,
    activeCanvasId,
    activeWellId,
    curveDataMapRef,
    curveDataVersion,
    wellDepthRangeByWellRef,
    updatePanelViewport,
}: UseCanvasViewportParams) {
    const primaryWellId = useMemo(() => {
        if (activeWellId) {
            return activeWellId;
        }

        if (!activeCanvas) {
            return null;
        }

        for (const panel of activeCanvas.panels) {
            for (const track of panel.tracks) {
                const curve = track.curves[0];
                if (curve) {
                    return curve.wellId;
                }
            }
        }

        return null;
    }, [activeCanvas, activeWellId]);

    const primaryWellName = useMemo(() => {
        if (activeCanvas && activeWellId) {
            for (const panel of activeCanvas.panels) {
                for (const track of panel.tracks) {
                    const curve = track.curves.find((item) => item.wellId === activeWellId);
                    if (curve) {
                        return curve.wellName;
                    }
                }
            }
        }
        return null;
    }, [activeCanvas, activeWellId]);

    const plottedDepthRange = useMemo(() => {
        if (!activeCanvas) {
            return null;
        }

        let minDepth = Number.POSITIVE_INFINITY;
        let maxDepth = Number.NEGATIVE_INFINITY;

        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    const data = curveDataMapRef.current.get(curve.curveId);
                    if (!data) {
                        return;
                    }

                    if (Number.isFinite(data.depthFrom) && Number.isFinite(data.depthTo) && data.depthFrom <= data.depthTo) {
                        minDepth = Math.min(minDepth, data.depthFrom);
                        maxDepth = Math.max(maxDepth, data.depthTo);
                        return;
                    }

                    for (let index = 0; index < data.depth.length; index += 1) {
                        const depth = data.depth[index];
                        if (!Number.isFinite(depth)) {
                            continue;
                        }
                        minDepth = Math.min(minDepth, depth);
                        maxDepth = Math.max(maxDepth, depth);
                    }
                });
            });
        });

        if (!Number.isFinite(minDepth) || !Number.isFinite(maxDepth)) {
            return null;
        }

        if (minDepth === maxDepth) {
            return { depthFrom: minDepth - 1, depthTo: maxDepth + 1 };
        }

        return { depthFrom: minDepth, depthTo: maxDepth };
    }, [activeCanvas, curveDataVersion]);

    const activeDepthRange = plottedDepthRange
        ?? (primaryWellId ? wellDepthRangeByWellRef.current[primaryWellId] ?? null : null);

    const updatePrimaryViewport = useCallback((depthFrom: number, depthTo: number) => {
        if (!activeCanvas) {
            return;
        }

        const primaryPanel = activeCanvas.panels[0];
        if (!primaryPanel) {
            return;
        }

        updatePanelViewport(activeCanvas.canvasId, primaryPanel.panelId, {
            depthFrom,
            depthTo,
        });
    }, [activeCanvas, updatePanelViewport]);

    // Clamp viewport to plotted depth range
    useEffect(() => {
        if (!activeCanvas || !activeCanvasId || !plottedDepthRange) {
            return;
        }

        const currentFrom = activeCanvas.masterViewport.depthFrom;
        const currentTo = activeCanvas.masterViewport.depthTo;
        const fullFrom = plottedDepthRange.depthFrom;
        const fullTo = plottedDepthRange.depthTo;
        const fullSpan = Math.max(fullTo - fullFrom, 1);
        const currentSpan = Math.max(currentTo - currentFrom, 1);
        const nextSpan = Math.min(currentSpan, fullSpan);

        if (
            currentFrom < fullFrom
            || currentTo > fullTo
            || !Number.isFinite(currentFrom)
            || !Number.isFinite(currentTo)
        ) {
            const maxDepthFrom = Math.max(fullFrom, fullTo - nextSpan);
            const nextFrom = Math.min(Math.max(currentFrom, fullFrom), maxDepthFrom);
            updatePrimaryViewport(nextFrom, nextFrom + nextSpan);
        }
    }, [activeCanvas, activeCanvasId, plottedDepthRange, updatePrimaryViewport]);

    return {
        primaryWellId,
        primaryWellName,
        plottedDepthRange,
        activeDepthRange,
        updatePrimaryViewport,
    };
}

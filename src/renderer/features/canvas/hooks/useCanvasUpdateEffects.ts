import { useEffect } from 'react';
import type { CanvasDocument } from '../../canvas-engine/models';

export function useCanvasUpdateEffects(
    activeCanvasId: string | null,
    activeCanvas: CanvasDocument | null,
    currentProjectPath: string | null,
    setCursorPosition: (value: null) => void,
    setIsJumpDepthOpen: (value: boolean) => void,
    setJumpDepthDraft: (value: string) => void,
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: Record<string, unknown>) => void,
    resolveFillOrder: (curve: CanvasDocument['panels'][number]['tracks'][number]['curves'][number]) => number,
    fillOrderSeedRef: React.MutableRefObject<number>,
) {
    useEffect(() => {
        setCursorPosition(null);
        setIsJumpDepthOpen(false);
        setJumpDepthDraft('');
    }, [currentProjectPath]);

    useEffect(() => {
        if (!activeCanvasId || !activeCanvas) return;
        let maxOrder = 0;
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (!curve.fill || curve.fill.mode === 'none') return;
                    if (typeof curve.fill.order === 'number') { maxOrder = Math.max(maxOrder, curve.fill.order); return; }
                    const nextOrder = resolveFillOrder(curve);
                    maxOrder = Math.max(maxOrder, nextOrder);
                    updateCurveProperties(activeCanvasId, panel.panelId, track.trackId, curve.instanceId, { fill: { ...curve.fill, order: nextOrder } });
                });
            });
        });
        fillOrderSeedRef.current = Math.max(fillOrderSeedRef.current, maxOrder + 1);
    }, [activeCanvasId, activeCanvas, updateCurveProperties]);
}

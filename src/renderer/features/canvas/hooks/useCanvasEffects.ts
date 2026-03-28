import { useEffect } from 'react';
import type React from 'react';
import type { CanvasDocument } from '../../canvas-engine/models';

interface UseCanvasEffectsParams {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    activeCanvasId: string | null;
    activeCanvas: CanvasDocument | null;
    currentProjectPath: string | null;
    setSurfaceSize: (size: { width: number; height: number }) => void;
    setCanvasContextMenu: (value: null) => void;
    setCursorPosition: (value: null) => void;
    setIsJumpDepthOpen: (value: boolean) => void;
    setJumpDepthDraft: (value: string) => void;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: Record<string, unknown>) => void;
    resolveFillOrder: (curve: CanvasDocument['panels'][number]['tracks'][number]['curves'][number]) => number;
    fillOrderSeedRef: React.MutableRefObject<number>;
}

export function useCanvasEffects(params: UseCanvasEffectsParams) {
    const {
        surfaceRef,
        activeCanvasId,
        activeCanvas,
        currentProjectPath,
        setSurfaceSize,
        setCanvasContextMenu,
        setCursorPosition,
        setIsJumpDepthOpen,
        setJumpDepthDraft,
        updateCurveProperties,
        resolveFillOrder,
        fillOrderSeedRef,
    } = params;

    // Surface resize observer
    useEffect(() => {
        if (!surfaceRef.current) return;
        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            setSurfaceSize({ width: entry.contentRect.width, height: entry.contentRect.height });
        });
        observer.observe(surfaceRef.current);
        return () => observer.disconnect();
    }, []);

    // Dismiss context menu on any click
    useEffect(() => {
        const handleClick = () => setCanvasContextMenu(null);
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, []);

    // Reset transient state when project changes
    useEffect(() => {
        setCursorPosition(null);
        setIsJumpDepthOpen(false);
        setJumpDepthDraft('');
    }, [currentProjectPath]);

    // Assign fill order to curves that lack one
    useEffect(() => {
        if (!activeCanvasId || !activeCanvas) return;
        let maxOrder = 0;
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (!curve.fill || curve.fill.mode === 'none') return;
                    if (typeof curve.fill.order === 'number') {
                        maxOrder = Math.max(maxOrder, curve.fill.order);
                        return;
                    }
                    const nextOrder = resolveFillOrder(curve);
                    maxOrder = Math.max(maxOrder, nextOrder);
                    updateCurveProperties(activeCanvasId, panel.panelId, track.trackId, curve.instanceId, {
                        fill: { ...curve.fill, order: nextOrder },
                    });
                });
            });
        });
        fillOrderSeedRef.current = Math.max(fillOrderSeedRef.current, maxOrder + 1);
    }, [activeCanvasId, activeCanvas, updateCurveProperties]);
}

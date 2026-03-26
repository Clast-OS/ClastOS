import React from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { useCanvasStore } from '../../../stores/canvasStore';

interface CanvasLike {
    canvasId: string;
    masterViewport: { depthFrom: number; depthTo: number };
    panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: CurveOnTrack[] }> }>;
}

interface UseCanvasKeyboardParams {
    activeCanvas: CanvasLike | null;
    activeCanvasId: string | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    canvases: Array<{ canvasId: string; name: string }>;
    selectedTrackId: string | null;
    selectedTrack: { trackId: string; curves: CurveOnTrack[] } | null;
    selectedCurveContext: { panelId: string; track: { trackId: string; curves: CurveOnTrack[] }; curve: CurveOnTrack } | null;
    selectedCurveSubItem: string | null;
    cursorDepth: number | null;
    nextCanvasName: string;
    pendingAdditiveSelectRef: React.RefObject<boolean>;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number) => string | null;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    selectCurve: (instanceId: string | null) => void;
    selectTrack: (trackId: string | null) => void;
    closePropertiesPanel: () => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setIsJumpDepthOpen: (open: boolean) => void;
    setJumpDepthDraft: (draft: string) => void;
    applyCurveFill: (
        context: { panelId: string; trackId: string; curve: CurveOnTrack },
        mode: 'left' | 'right' | 'reference' | 'none',
    ) => void;
}

export function useCanvasKeyboard(params: UseCanvasKeyboardParams) {
    const {
        activeCanvas,
        activeCanvasId,
        activeDepthRange,
        canvases,
        selectedTrackId,
        selectedTrack,
        selectedCurveContext,
        selectedCurveSubItem,
        cursorDepth,
        nextCanvasName,
        pendingAdditiveSelectRef,
        createCanvas,
        setActiveCanvas,
        addTrack,
        addCurveToTrack,
        removeCurveFromTrack,
        removeTrack,
        selectCurve,
        selectTrack,
        closePropertiesPanel,
        updatePrimaryViewport,
        setIsJumpDepthOpen,
        setJumpDepthDraft,
        applyCurveFill,
    } = params;

    const handleCanvasKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (!activeCanvas) {
            return;
        }

        const target = event.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
            return;
        }

        const primaryPanel = activeCanvas.panels[0];
        const visibleSpan = activeCanvas.masterViewport.depthTo - activeCanvas.masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        const fullSpan = fullDepthTo - fullDepthFrom;
        const scrollIncrement = Math.max(1, visibleSpan * 0.05);

        const scrollByDepth = (delta: number) => {
            const maxDepthFrom = Math.max(fullDepthFrom, fullDepthTo - visibleSpan);
            const nextFrom = Math.min(Math.max(activeCanvas.masterViewport.depthFrom + delta, fullDepthFrom), maxDepthFrom);
            updatePrimaryViewport(nextFrom, nextFrom + visibleSpan);
        };

        const cycleTrackSelection = (direction: -1 | 1) => {
            const tracks = activeCanvas.panels.flatMap((panel) => panel.tracks);
            if (tracks.length === 0) {
                return;
            }

            const currentIndex = tracks.findIndex((track) => track.trackId === selectedTrackId);
            const nextIndex = currentIndex === -1
                ? 0
                : (currentIndex + direction + tracks.length) % tracks.length;
            selectTrack(tracks[nextIndex].trackId);
        };

        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n') {
            event.preventDefault();
            const canvasId = createCanvas(nextCanvasName);
            setActiveCanvas(canvasId);
            return;
        }

        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
            event.preventDefault();
            if (!selectedCurveContext || !activeCanvas) {
                return;
            }

            const { panelId, track, curve } = selectedCurveContext;
            const duplicateCurve: Omit<CurveOnTrack, 'instanceId'> = {
                curveId: curve.curveId,
                curveName: curve.curveName,
                wellId: curve.wellId,
                wellName: curve.wellName,
                color: curve.color,
                lineWidth: curve.lineWidth,
                opacity: curve.opacity,
                scaleMin: curve.scaleMin,
                scaleMax: curve.scaleMax,
                scaleType: curve.scaleType,
                scaleReversed: curve.scaleReversed,
                visible: curve.visible,
                unit: curve.unit,
            };
            addCurveToTrack(activeCanvas.canvasId, panelId, track.trackId, duplicateCurve);
            return;
        }

        if ((event.metaKey || event.ctrlKey) && event.key === 'Tab') {
            event.preventDefault();
            if (canvases.length <= 1 || !activeCanvasId) {
                return;
            }

            const activeIndex = canvases.findIndex((canvas) => canvas.canvasId === activeCanvasId);
            const nextIndex = activeIndex === -1 ? 0 : (activeIndex + 1) % canvases.length;
            setActiveCanvas(canvases[nextIndex].canvasId);
            return;
        }

        switch (event.key) {
        case 'Escape':
            event.preventDefault();
            setIsJumpDepthOpen(false);
            closePropertiesPanel();
            selectCurve(null);
            selectTrack(null);
            pendingAdditiveSelectRef.current = false;
            break;
        case 'Home':
            event.preventDefault();
            updatePrimaryViewport(fullDepthFrom, fullDepthFrom + visibleSpan);
            break;
        case 'End':
            event.preventDefault();
            updatePrimaryViewport(fullDepthTo - visibleSpan, fullDepthTo);
            break;
        case '0':
            event.preventDefault();
            updatePrimaryViewport(fullDepthFrom, fullDepthTo);
            break;
        case '+':
        case '=': {
            event.preventDefault();
            const nextSpan = Math.max(visibleSpan * 0.8, 10);
            const center = activeCanvas.masterViewport.depthFrom + visibleSpan / 2;
            updatePrimaryViewport(center - nextSpan / 2, center + nextSpan / 2);
            break;
        }
        case '-': {
            event.preventDefault();
            const nextSpan = Math.min(visibleSpan * 1.25, fullSpan);
            const center = activeCanvas.masterViewport.depthFrom + visibleSpan / 2;
            const nextFrom = Math.max(fullDepthFrom, center - nextSpan / 2);
            updatePrimaryViewport(nextFrom, Math.min(fullDepthTo, nextFrom + nextSpan));
            break;
        }
        case 'g':
        case 'G': {
            event.preventDefault();
            setJumpDepthDraft(
                cursorDepth !== null
                    ? cursorDepth.toFixed(2)
                    : activeCanvas.masterViewport.depthFrom.toFixed(2),
            );
            setIsJumpDepthOpen(true);
            break;
        }
        case 't':
        case 'T':
            event.preventDefault();
            if (primaryPanel) {
                addTrack(activeCanvas.canvasId, primaryPanel.panelId);
            }
            break;
        case 'Delete':
        case 'Backspace':
            if ((event.target as HTMLElement).tagName === 'INPUT') {
                return;
            }
            event.preventDefault();
            if (selectedCurveContext) {
                if (selectedCurveSubItem === 'shading') {
                    applyCurveFill({
                        panelId: selectedCurveContext.panelId,
                        trackId: selectedCurveContext.track.trackId,
                        curve: selectedCurveContext.curve,
                    }, 'none');
                    return;
                }
                removeCurveFromTrack(
                    activeCanvas.canvasId,
                    selectedCurveContext.panelId,
                    selectedCurveContext.track.trackId,
                    selectedCurveContext.curve.instanceId,
                );
            } else if (selectedTrack) {
                const owningPanel = activeCanvas.panels.find((panel) => panel.tracks.some((track) => track.trackId === selectedTrack.trackId));
                if (owningPanel) {
                    removeTrack(activeCanvas.canvasId, owningPanel.panelId, selectedTrack.trackId);
                }
            }
            break;
        case 'ArrowLeft':
            event.preventDefault();
            cycleTrackSelection(-1);
            break;
        case 'ArrowRight':
            event.preventDefault();
            cycleTrackSelection(1);
            break;
        case 'ArrowUp':
            event.preventDefault();
            if (selectedCurveContext && activeCanvasId) {
                useCanvasStore.getState().reorderCurveOnTrack(
                    activeCanvasId,
                    selectedCurveContext.panelId,
                    selectedCurveContext.track.trackId,
                    selectedCurveContext.curve.instanceId,
                    -1,
                );
            } else {
                scrollByDepth(-scrollIncrement);
            }
            break;
        case 'ArrowDown':
            event.preventDefault();
            if (selectedCurveContext && activeCanvasId) {
                useCanvasStore.getState().reorderCurveOnTrack(
                    activeCanvasId,
                    selectedCurveContext.panelId,
                    selectedCurveContext.track.trackId,
                    selectedCurveContext.curve.instanceId,
                    1,
                );
            } else {
                scrollByDepth(scrollIncrement);
            }
            break;
        default:
            break;
        }
    };

    return { handleCanvasKeyDown };
}

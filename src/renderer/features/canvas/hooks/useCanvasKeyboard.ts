import React from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { useCanvasStore } from '../../../stores/canvasStore';
import { handleViewportKey } from './canvasViewportKeys';

interface UseCanvasKeyboardParams {
    activeCanvas: { canvasId: string; masterViewport: { depthFrom: number; depthTo: number }; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: CurveOnTrack[] }> }> } | null;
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
    applyCurveFill: (context: { panelId: string; trackId: string; curve: CurveOnTrack }, mode: 'left' | 'right' | 'reference' | 'none') => void;
}

export function useCanvasKeyboard(params: UseCanvasKeyboardParams) {
    const { activeCanvas, activeCanvasId, activeDepthRange, canvases, selectedTrackId, selectedTrack, selectedCurveContext, selectedCurveSubItem, cursorDepth, nextCanvasName, pendingAdditiveSelectRef, createCanvas, setActiveCanvas, addTrack, addCurveToTrack, removeCurveFromTrack, removeTrack, selectCurve, selectTrack, closePropertiesPanel, updatePrimaryViewport, setIsJumpDepthOpen, setJumpDepthDraft, applyCurveFill } = params;

    const handleCanvasKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (!activeCanvas) return;
        const target = event.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

        const { masterViewport } = activeCanvas;
        const visibleSpan = masterViewport.depthTo - masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? masterViewport.depthTo;

        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n') {
            event.preventDefault();
            setActiveCanvas(createCanvas(nextCanvasName));
            return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd' && selectedCurveContext && activeCanvas) {
            event.preventDefault();
            const { panelId, track, curve } = selectedCurveContext;
            const dup: Omit<CurveOnTrack, 'instanceId'> = { curveId: curve.curveId, curveName: curve.curveName, wellId: curve.wellId, wellName: curve.wellName, color: curve.color, lineWidth: curve.lineWidth, opacity: curve.opacity, scaleMin: curve.scaleMin, scaleMax: curve.scaleMax, scaleType: curve.scaleType, scaleReversed: curve.scaleReversed, visible: curve.visible, unit: curve.unit };
            addCurveToTrack(activeCanvas.canvasId, panelId, track.trackId, dup);
            return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key === 'Tab' && canvases.length > 1 && activeCanvasId) {
            event.preventDefault();
            const idx = canvases.findIndex((c) => c.canvasId === activeCanvasId);
            setActiveCanvas(canvases[(idx === -1 ? 0 : (idx + 1) % canvases.length)].canvasId);
            return;
        }

        if (event.key === 'Escape') { event.preventDefault(); setIsJumpDepthOpen(false); closePropertiesPanel(); selectCurve(null); selectTrack(null); pendingAdditiveSelectRef.current = false; return; }
        if (event.key === 't' || event.key === 'T') { event.preventDefault(); const p = activeCanvas.panels[0]; if (p) addTrack(activeCanvas.canvasId, p.panelId); return; }
        if ((event.key === 'Delete' || event.key === 'Backspace') && target.tagName !== 'INPUT') {
            event.preventDefault();
            if (selectedCurveContext) {
                if (selectedCurveSubItem === 'shading') { applyCurveFill({ panelId: selectedCurveContext.panelId, trackId: selectedCurveContext.track.trackId, curve: selectedCurveContext.curve }, 'none'); return; }
                removeCurveFromTrack(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId);
            } else if (selectedTrack) {
                const panel = activeCanvas.panels.find((p) => p.tracks.some((t) => t.trackId === selectedTrack.trackId));
                if (panel) removeTrack(activeCanvas.canvasId, panel.panelId, selectedTrack.trackId);
            }
            return;
        }
        const tracks = activeCanvas.panels.flatMap((p) => p.tracks);
        if (event.key === 'ArrowLeft') { event.preventDefault(); const idx = tracks.findIndex((t) => t.trackId === selectedTrackId); selectTrack(tracks[Math.max(0, idx === -1 ? 0 : (idx - 1 + tracks.length) % tracks.length)]?.trackId ?? null); return; }
        if (event.key === 'ArrowRight') { event.preventDefault(); const idx = tracks.findIndex((t) => t.trackId === selectedTrackId); selectTrack(tracks[(idx === -1 ? 0 : (idx + 1) % tracks.length)]?.trackId ?? null); return; }
        if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && selectedCurveContext && activeCanvasId) {
            event.preventDefault();
            useCanvasStore.getState().reorderCurveOnTrack(activeCanvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId, event.key === 'ArrowUp' ? -1 : 1);
            return;
        }
        handleViewportKey({ key: event.key, visibleSpan, fullDepthFrom, fullDepthTo, fullSpan: fullDepthTo - fullDepthFrom, masterDepthFrom: masterViewport.depthFrom, cursorDepth, updatePrimaryViewport, setIsJumpDepthOpen, setJumpDepthDraft, preventDefault: () => event.preventDefault() });
    };

    return { handleCanvasKeyDown };
}

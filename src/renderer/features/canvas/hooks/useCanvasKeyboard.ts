import React from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { handleViewportKey } from './canvasViewportKeys';
import { handleCanvasShortcuts } from './useCanvasKeyboardShortcuts';
import { handleCanvasActions } from './useCanvasKeyboardActions';
import { handleCanvasNavigation } from './useCanvasKeyboardNavigation';

interface UseCanvasKeyboardParams {
    activeCanvas: { canvasId: string; masterViewport: { depthFrom: number; depthTo: number }; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: CurveOnTrack[] }> }> } | null;
    activeCanvasId: string | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    canvases: Array<{ canvasId: string; name: string }>;
    zoneCreationTrackId: string | null;
    selectedTrackId: string | null;
    selectedTrack: { trackId: string; curves: CurveOnTrack[] } | null;
    selectedCurveContext: { panelId: string; track: { trackId: string; curves: CurveOnTrack[] }; curve: CurveOnTrack } | null;
    selectedCurveSubItem: string | null;
    cursorDepth: number | null;
    nextCanvasName: string;
    pendingAdditiveSelectRef: React.RefObject<boolean>;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    bindCanvasToView: (canvasId: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number) => string | null;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    selectCurve: (instanceId: string | null) => void;
    selectTrack: (trackId: string | null) => void;
    setZoneCreationExitPromptTrackId: (trackId: string | null) => void;
    closePropertiesPanel: () => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setIsJumpDepthOpen: (open: boolean) => void;
    setJumpDepthDraft: (draft: string) => void;
    applyCurveFill: (context: { panelId: string; trackId: string; curve: CurveOnTrack }, mode: 'left' | 'right' | 'reference' | 'none') => void;
}

export function useCanvasKeyboard(params: UseCanvasKeyboardParams) {
    const { activeCanvas, activeCanvasId, activeDepthRange, canvases, zoneCreationTrackId, selectedTrackId, selectedTrack, selectedCurveContext, selectedCurveSubItem, cursorDepth, nextCanvasName, pendingAdditiveSelectRef, createCanvas, setActiveCanvas, bindCanvasToView, addTrack, addCurveToTrack, removeCurveFromTrack, removeTrack, selectCurve, selectTrack, setZoneCreationExitPromptTrackId, closePropertiesPanel, updatePrimaryViewport, setIsJumpDepthOpen, setJumpDepthDraft, applyCurveFill } = params;

    const handleCanvasKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (!activeCanvas) return;
        const target = event.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

        const { masterViewport } = activeCanvas;
        const visibleSpan = masterViewport.depthTo - masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? masterViewport.depthTo;

        if (handleCanvasShortcuts(event, { activeCanvas, activeCanvasId, canvases, selectedCurveContext, nextCanvasName, createCanvas, setActiveCanvas, bindCanvasToView, addCurveToTrack })) return;
        if (handleCanvasActions(event, { activeCanvas, zoneCreationTrackId, selectedCurveContext, selectedCurveSubItem, selectedTrack, pendingAdditiveSelectRef, removeCurveFromTrack, removeTrack, selectCurve, selectTrack, setZoneCreationExitPromptTrackId, closePropertiesPanel, setIsJumpDepthOpen, addTrack, applyCurveFill })) return;

        const tracks = activeCanvas.panels.flatMap((p) => p.tracks);
        if (handleCanvasNavigation(event, tracks, { activeCanvasId, selectedTrackId, selectedCurveContext, selectTrack })) return;

        handleViewportKey({ key: event.key, visibleSpan, fullDepthFrom, fullDepthTo, fullSpan: fullDepthTo - fullDepthFrom, masterDepthFrom: masterViewport.depthFrom, cursorDepth, updatePrimaryViewport, setIsJumpDepthOpen, setJumpDepthDraft, preventDefault: () => event.preventDefault() });
    };

    return { handleCanvasKeyDown };
}

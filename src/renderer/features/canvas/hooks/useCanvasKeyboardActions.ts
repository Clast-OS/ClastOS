import React from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { usePropertiesStore } from '../../../stores/propertiesStore';

interface ActionDeps {
    activeCanvas: { canvasId: string; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: CurveOnTrack[] }> }> } | null;
    zoneCreationTrackId: string | null;
    selectedCurveContext: { panelId: string; track: { trackId: string }; curve: CurveOnTrack } | null;
    selectedCurveSubItem: string | null;
    selectedTrack: { trackId: string } | null;
    pendingAdditiveSelectRef: React.RefObject<boolean>;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    selectCurve: (instanceId: string | null) => void;
    selectTrack: (trackId: string | null) => void;
    setZoneCreationExitPromptTrackId: (trackId: string | null) => void;
    closePropertiesPanel: () => void;
    setIsJumpDepthOpen: (open: boolean) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number) => string | null;
    applyCurveFill: (context: { panelId: string; trackId: string; curve: CurveOnTrack }, mode: 'left' | 'right' | 'reference' | 'none') => void;
}

export function handleCanvasActions(event: React.KeyboardEvent<HTMLDivElement>, deps: ActionDeps): boolean {
    const { activeCanvas, zoneCreationTrackId, selectedCurveContext, selectedCurveSubItem, selectedTrack, pendingAdditiveSelectRef, removeCurveFromTrack, removeTrack, selectCurve, selectTrack, setZoneCreationExitPromptTrackId, closePropertiesPanel, setIsJumpDepthOpen, addTrack, applyCurveFill } = deps;

    if (event.key === 'Escape') {
        event.preventDefault();
        setIsJumpDepthOpen(false);
        if (zoneCreationTrackId) {
            selectCurve(null);
            selectTrack(zoneCreationTrackId);
            if (activeCanvas) {
                usePropertiesStore.getState().setContext({
                    type: 'track',
                    canvasId: activeCanvas.canvasId,
                    trackId: zoneCreationTrackId,
                });
            }
            setZoneCreationExitPromptTrackId(zoneCreationTrackId);
            pendingAdditiveSelectRef.current = false;
            return true;
        }
        setZoneCreationExitPromptTrackId(null);
        closePropertiesPanel();
        selectCurve(null);
        selectTrack(null);
        pendingAdditiveSelectRef.current = false;
        return true;
    }

    if ((event.key === 't' || event.key === 'T') && activeCanvas) {
        event.preventDefault();
        const p = activeCanvas.panels[0];
        if (p) addTrack(activeCanvas.canvasId, p.panelId);
        return true;
    }

    if ((event.key === 'Delete' || event.key === 'Backspace') && activeCanvas) {
        const target = event.target as HTMLElement;
        if (target.tagName === 'INPUT') return false;
        event.preventDefault();
        if (selectedCurveContext) {
            if (selectedCurveSubItem === 'shading') {
                applyCurveFill({ panelId: selectedCurveContext.panelId, trackId: selectedCurveContext.track.trackId, curve: selectedCurveContext.curve }, 'none');
                return true;
            }
            removeCurveFromTrack(activeCanvas.canvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId, selectedCurveContext.curve.instanceId);
        } else if (selectedTrack) {
            const panel = activeCanvas.panels.find((p) => p.tracks.some((t) => t.trackId === selectedTrack.trackId));
            if (panel) removeTrack(activeCanvas.canvasId, panel.panelId, selectedTrack.trackId);
        }
        return true;
    }

    return false;
}

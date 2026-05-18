import React from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';

interface ShortcutDeps {
    activeCanvas: { canvasId: string } | null;
    activeCanvasId: string | null;
    canvases: Array<{ canvasId: string; name: string }>;
    selectedCurveContext: { panelId: string; track: { trackId: string }; curve: CurveOnTrack } | null;
    nextCanvasName: string;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    bindCanvasToView: (canvasId: string) => void;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
}

export function handleCanvasShortcuts(event: React.KeyboardEvent<HTMLDivElement>, deps: ShortcutDeps): boolean {
    const { activeCanvas, activeCanvasId, canvases, selectedCurveContext, nextCanvasName, createCanvas, setActiveCanvas, bindCanvasToView, addCurveToTrack } = deps;

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        const canvasId = createCanvas(nextCanvasName);
        setActiveCanvas(canvasId);
        bindCanvasToView(canvasId);
        return true;
    }

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd' && selectedCurveContext && activeCanvas) {
        event.preventDefault();
        const { panelId, track, curve } = selectedCurveContext;
        const dup: Omit<CurveOnTrack, 'instanceId'> = {
            curveId: curve.curveId, curveName: curve.curveName, wellId: curve.wellId,
            wellName: curve.wellName, color: curve.color, lineWidth: curve.lineWidth,
            opacity: curve.opacity, scaleMin: curve.scaleMin, scaleMax: curve.scaleMax,
            scaleType: curve.scaleType, scaleReversed: curve.scaleReversed,
            visible: curve.visible, unit: curve.unit,
        };
        addCurveToTrack(activeCanvas.canvasId, panelId, track.trackId, dup);
        return true;
    }

    if ((event.metaKey || event.ctrlKey) && event.key === 'Tab' && canvases.length > 1 && activeCanvasId) {
        event.preventDefault();
        const idx = canvases.findIndex((c) => c.canvasId === activeCanvasId);
        const canvasId = canvases[(idx === -1 ? 0 : (idx + 1) % canvases.length)].canvasId;
        setActiveCanvas(canvasId);
        bindCanvasToView(canvasId);
        return true;
    }

    return false;
}

import type { CanvasDocument, TrackType } from '../../canvas-engine/models';
import type { CurveDropTarget } from '../../canvas-engine/CanvasEngine';

export interface ContextMenuState {
    dropTarget: CurveDropTarget | null;
}

type CurveCtx = CanvasDocument['panels'][number]['tracks'][number]['curves'][number];

export interface UseContextMenuHandlersParams {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    primaryWellId: string | null;
    primaryWellName: string | null;
    nextCanvasName: string;
    selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CurveCtx }>;
    selectedCurvePairForBetween: Array<{ panelId: string; trackId: string; curve: CurveCtx }> | null;
    canvasContextMenu: ContextMenuState | null;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    bindCanvasToView: (canvasId: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number, type?: TrackType) => string | null;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<CanvasDocument['panels'][number]['tracks'][number]>) => void;
    saveCanvasesToDB: () => Promise<void>;
    toggleCrosshair: () => void;
    zoomWithFactor: (factor: number) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    applyCurveFill: (ctx: { panelId: string; trackId: string; curve: CurveCtx }, side: 'left' | 'right') => void;
    applyReferenceBaseline: (ctx: { panelId: string; trackId: string; curve: CurveCtx }) => void;
    applyBetweenFill: (pair: Array<{ panelId: string; trackId: string; curve: CurveCtx }>) => void;
    beginZoneCreation: (trackId: string) => void;
    setError: (msg: string | null) => void;
    clearCanvasContextMenu: () => void;
}

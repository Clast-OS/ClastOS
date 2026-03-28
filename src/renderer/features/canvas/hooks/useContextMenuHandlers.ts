import type { CanvasDocument, TrackType } from '../../canvas-engine/models';
import type { CurveDropTarget } from '../../canvas-engine/CanvasEngine';
import { useCanvasStore } from '../../../stores/canvasStore';

interface ContextMenuState {
    dropTarget: CurveDropTarget | null;
}

interface UseContextMenuHandlersParams {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    nextCanvasName: string;
    selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CanvasDocument['panels'][number]['tracks'][number]['curves'][number] }>;
    selectedCurvePairForBetween: Array<{ panelId: string; trackId: string; curve: CanvasDocument['panels'][number]['tracks'][number]['curves'][number] }> | null;
    canvasContextMenu: ContextMenuState | null;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number, type?: TrackType) => string | null;
    saveCanvasesToDB: () => Promise<void>;
    toggleCrosshair: () => void;
    zoomWithFactor: (factor: number) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    applyCurveFill: (ctx: { panelId: string; trackId: string; curve: CanvasDocument['panels'][number]['tracks'][number]['curves'][number] }, side: 'left' | 'right') => void;
    applyReferenceBaseline: (ctx: { panelId: string; trackId: string; curve: CanvasDocument['panels'][number]['tracks'][number]['curves'][number] }) => void;
    applyBetweenFill: (pair: Array<{ panelId: string; trackId: string; curve: CanvasDocument['panels'][number]['tracks'][number]['curves'][number] }>) => void;
    setError: (msg: string | null) => void;
    clearCanvasContextMenu: () => void;
}

function resolveInsertTarget(canvas: CanvasDocument, dropTarget: CurveDropTarget | null) {
    const primaryPanel = canvas.panels[0];
    const targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId;
    let insertIndex: number | undefined;
    if (dropTarget?.type === 'insert') {
        insertIndex = dropTarget.insertIndex;
    } else if (dropTarget?.type === 'track') {
        const targetPanel = canvas.panels.find((p) => p.panelId === targetPanelId);
        const trackIndex = targetPanel?.tracks.findIndex((t) => t.trackId === dropTarget.trackId) ?? -1;
        if (trackIndex >= 0) insertIndex = trackIndex + 1;
    }
    return { primaryPanel, targetPanelId, insertIndex };
}

export function useContextMenuHandlers(params: UseContextMenuHandlersParams) {
    const {
        activeCanvas, activeCanvasId, activeDepthRange, nextCanvasName,
        selectedCurveContexts, selectedCurvePairForBetween, canvasContextMenu,
        createCanvas, setActiveCanvas, addTrack, saveCanvasesToDB, toggleCrosshair,
        zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline,
        applyBetweenFill, setError, clearCanvasContextMenu,
    } = params;

    const ensureCanvas = (): string | null => {
        let canvasId = activeCanvasId;
        if (!canvasId) { canvasId = createCanvas(nextCanvasName); setActiveCanvas(canvasId); }
        return canvasId;
    };

    const resolveCanvas = (canvasId: string) => {
        const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId) ?? null;
        if (!canvas || canvas.panels.length === 0) { setError('Well Canvas is missing its primary panel'); return null; }
        return canvas;
    };

    const onAddTrack = () => {
        const canvasId = ensureCanvas();
        if (!canvasId) return;
        const canvas = resolveCanvas(canvasId);
        if (!canvas) return;
        const { primaryPanel, targetPanelId, insertIndex } = resolveInsertTarget(canvas, canvasContextMenu?.dropTarget ?? null);
        const created = addTrack(canvasId, targetPanelId, insertIndex);
        if (!created && targetPanelId !== primaryPanel.panelId) addTrack(canvasId, primaryPanel.panelId);
    };

    const onAddDepthTrack = () => {
        const canvasId = ensureCanvas();
        if (!canvasId) return;
        const canvas = resolveCanvas(canvasId);
        if (!canvas) return;
        const { primaryPanel, targetPanelId, insertIndex } = resolveInsertTarget(canvas, canvasContextMenu?.dropTarget ?? null);
        const created = addTrack(canvasId, targetPanelId, insertIndex, 'depth');
        if (!created && targetPanelId !== primaryPanel.panelId) addTrack(canvasId, primaryPanel.panelId, undefined, 'depth');
    };

    const onSave = () => { if (activeCanvasId) void saveCanvasesToDB(); };
    const onToggleCrosshair = () => toggleCrosshair();
    const onZoomIn = () => zoomWithFactor(0.8);
    const onZoomOut = () => zoomWithFactor(1.25);
    const onResetZoom = () => {
        if (!activeCanvas) return;
        const f = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const t = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        updatePrimaryViewport(f, t);
    };
    const onShadeLeft = selectedCurveContexts.length === 1 ? () => applyCurveFill(selectedCurveContexts[0], 'left') : undefined;
    const onShadeRight = selectedCurveContexts.length === 1 ? () => applyCurveFill(selectedCurveContexts[0], 'right') : undefined;
    const onSetBaseline = selectedCurveContexts.length === 1 ? () => applyReferenceBaseline(selectedCurveContexts[0]) : undefined;
    const onShadeBetween = selectedCurvePairForBetween ? () => applyBetweenFill(selectedCurvePairForBetween) : undefined;

    return { onAddTrack, onAddDepthTrack, onSave, onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom, onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween, onClose: clearCanvasContextMenu };
}

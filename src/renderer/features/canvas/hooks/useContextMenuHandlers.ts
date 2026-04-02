import { useContextMenuHandlersWell } from './useContextMenuHandlersWell';
import { useContextMenuHandlersDataset } from './useContextMenuHandlersDataset';
import type { UseContextMenuHandlersParams } from './useContextMenuHandlersTypes';

export function useContextMenuHandlers(params: UseContextMenuHandlersParams) {
    const { activeCanvas, activeCanvasId, activeDepthRange, nextCanvasName, selectedCurveContexts, selectedCurvePairForBetween, canvasContextMenu, createCanvas, setActiveCanvas, addTrack, saveCanvasesToDB, toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, setError, clearCanvasContextMenu } = params;

    const { onAddTrack, onAddDepthTrack, onSave } = useContextMenuHandlersWell({
        activeCanvasId, canvasContextMenu, nextCanvasName, createCanvas, setActiveCanvas, addTrack, saveCanvasesToDB, setError,
    });

    const { onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom, onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween, onClose } = useContextMenuHandlersDataset({
        activeCanvas, activeDepthRange, selectedCurveContexts, selectedCurvePairForBetween, toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, clearCanvasContextMenu,
    });

    return { onAddTrack, onAddDepthTrack, onSave, onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom, onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween, onClose };
}

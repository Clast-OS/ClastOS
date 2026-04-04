import { useContextMenuHandlersWell } from './useContextMenuHandlersWell';
import { useContextMenuHandlersDataset } from './useContextMenuHandlersDataset';
import type { UseContextMenuHandlersParams } from './useContextMenuHandlersTypes';

export function useContextMenuHandlers(params: UseContextMenuHandlersParams) {
    const { activeCanvas, activeCanvasId, activeDepthRange, nextCanvasName, selectedCurveContexts, selectedCurvePairForBetween, canvasContextMenu, createCanvas, setActiveCanvas, addTrack, toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, setError, clearCanvasContextMenu } = params;

    const { onAddTrack, onAddDepthTrack } = useContextMenuHandlersWell({
        activeCanvasId, canvasContextMenu, nextCanvasName, createCanvas, setActiveCanvas, addTrack, setError,
    });

    const { onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom, onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween, onClose } = useContextMenuHandlersDataset({
        activeCanvas, activeDepthRange, selectedCurveContexts, selectedCurvePairForBetween, toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, clearCanvasContextMenu,
    });

    return { onAddTrack, onAddDepthTrack, onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom, onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween, onClose };
}

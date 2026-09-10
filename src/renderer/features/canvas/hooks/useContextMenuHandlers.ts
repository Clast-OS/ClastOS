import { useContextMenuHandlersWell } from './useContextMenuHandlersWell';
import { useContextMenuHandlersDataset } from './useContextMenuHandlersDataset';
import type { UseContextMenuHandlersParams } from './useContextMenuHandlersTypes';

export function useContextMenuHandlers(params: UseContextMenuHandlersParams) {
    const { activeCanvas, activeCanvasId, activeDepthRange, primaryWellId, primaryWellName, nextCanvasName, selectedCurveContexts, selectedCurvePairForBetween, canvasContextMenu, createCanvas, setActiveCanvas, bindCanvasToView, addTrack, updateTrackProperties, toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, beginZoneCreation, setError, clearCanvasContextMenu } = params;

    const { onAddTrack, onAddDepthTrack, onCreateZones } = useContextMenuHandlersWell({
        activeCanvasId, activeDepthRange, primaryWellId, primaryWellName, canvasContextMenu, nextCanvasName, createCanvas, setActiveCanvas, bindCanvasToView, addTrack, updateTrackProperties, beginZoneCreation, setError,
    });

    const { onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom, onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween, onClose } = useContextMenuHandlersDataset({
        activeCanvas, activeDepthRange, selectedCurveContexts, selectedCurvePairForBetween, toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, clearCanvasContextMenu,
    });

    return { onAddTrack, onAddDepthTrack, onCreateZones, onToggleCrosshair, onZoomIn, onZoomOut, onResetZoom, onShadeLeft, onShadeRight, onSetBaseline, onShadeBetween, onClose };
}

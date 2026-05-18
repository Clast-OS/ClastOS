import { useEffect } from 'react';
import { useWellCanvasBootstrap } from './useWellCanvasBootstrap';
import { useCanvasData } from '../features/canvas/hooks/useCanvasData';
import { useCanvasViewport } from '../features/canvas/hooks/useCanvasViewport';
import { useCanvasEngine } from '../features/canvas/hooks/useCanvasEngine';
import { useCanvasMountEffects } from '../features/canvas/hooks/useCanvasMountEffects';
import { useCanvasUpdateEffects } from '../features/canvas/hooks/useCanvasUpdateEffects';
import { useCanvasCleanupEffects } from '../features/canvas/hooks/useCanvasCleanupEffects';
import { useCanvasCallbacks } from '../features/canvas/hooks/useCanvasCallbacks';
import { useCanvasDragDrop } from '../features/canvas/hooks/useCanvasDragDrop';
import { useCanvasKeyboard } from '../features/canvas/hooks/useCanvasKeyboard';
import { useCanvasSurfaceHandlers } from '../features/canvas/hooks/useCanvasSurfaceHandlers';
import { useContextMenuHandlers } from '../features/canvas/hooks/useContextMenuHandlers';
import { useTrackReorder } from '../features/canvas/hooks/useTrackReorder';
import { useTrackResize } from '../features/canvas/hooks/useTrackResize';
import { useBaselineDrag } from '../features/canvas/hooks/useBaselineDrag';
import { useCurveFill, pixelToCurveValue, resolveReferenceFillDefaults } from '../features/canvas/hooks/useCurveFill';
import { useCanvasZones } from './useCanvasZones';
import {
    useTrackLayout, useSelectedTrack, useSelectedTrackContext, useSelectedCurveContext, useSelectedCurveContexts,
    useSelectedCurvePairForBetween, useTooltipValues,
} from './useCanvasViewSelectors';
import { useCanvasStore } from '../stores/canvasStore';

type Boot = ReturnType<typeof useWellCanvasBootstrap>;

export function useWellCanvasSession(boot: Boot, isVisible: boolean) {
    const { s, activeTheme, selectedDepths, selectionColor, store, canvasId, activeCanvas, currentProjectPath, activeProject, engineRef, curveMetadataByWellRef, updateInstance, nextCanvasName, setLocalError } = boot;
    const { curveDataMapRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion } = useCanvasData({ activeCanvasId: canvasId, activeCanvas, currentProjectPath, removeCurveFromTrack: store.removeCurveFromTrack });
    const { primaryWellId, primaryWellName, activeDepthRange, updatePrimaryViewport } = useCanvasViewport({ activeCanvas, activeCanvasId: canvasId, activeWellId: store.activeWellId, curveDataMapRef, curveDataVersion, wellDepthRangeByWellRef, updatePanelViewport: store.updatePanelViewport });
    useCanvasEngine({ engineRef, containerRef: s.containerRef, pendingAdditiveSelectRef: s.pendingAdditiveSelectRef, setCursorPosition: s.setCursorPosition, activeTheme, activeWellId: store.activeWellId, activeCanvas, activeDepthRange, curveDataMapRef, curveDataVersion, selectedTrackId: store.selectedTrackId, selectedCurveInstanceId: store.selectedCurveInstanceId, selectedCurveInstanceIds: store.selectedCurveInstanceIds, unitSystem: activeProject?.unit_system ?? null, crosshairEnabled: store.crosshairEnabled, isVisible, selectedDepths, selectionColor, activeCanvasId: canvasId, cursorDepth: store.cursorDepth });
    const trackLayout = useTrackLayout(activeCanvas);
    const selCurveCtx = useSelectedCurveContext(activeCanvas, store.selectedCurveInstanceId);
    const selCurveCtxs = useSelectedCurveContexts(activeCanvas, store.selectedCurveInstanceIds);
    const selectedCurvePairForBetween = useSelectedCurvePairForBetween(selCurveCtxs);
    const tooltipValues = useTooltipValues(activeCanvas, store.cursorDepth, store.crosshairEnabled, curveDataMapRef, curveDataVersion);
    const { isDragOver, handleDragOver, handleDragLeave, handleDrop } = useCanvasDragDrop({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, engineRef, curveMetadataByWellRef, activeCanvas, nextCanvasName, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, setActiveWell: store.setActiveWell, addTrack: store.addTrack, updateTrackProperties: store.updateTrackProperties, updatePanelViewport: store.updatePanelViewport, addCurveToTrack: store.addCurveToTrack, setError, onCanvasCreated: (cid: string) => updateInstance({ canvasId: cid }) });
    const { resolveFillOrder, applyReferenceBaseline, zoomWithFactor, applyCurveFill, applyBetweenFill } = useCurveFill({ activeCanvasId: canvasId, activeCanvas, activeDepthRange, curveDataMapRef, fillOrderSeedRef: s.fillOrderSeedRef, updateCurveProperties: store.updateCurveProperties, updatePrimaryViewport, setError });
    const { handleBaselineDragStart } = useBaselineDrag({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvasId: canvasId, trackLayoutItems: trackLayout.items, pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, updateCurveProperties: store.updateCurveProperties });
    const zones = useCanvasZones({
        activeCanvas,
        activeCanvasId: canvasId,
        primaryWellId,
        primaryWellName,
        focusSurface: () => s.surfaceRef.current?.focus(),
        surfaceHeight: s.surfaceSize.height,
        trackLayoutItems: trackLayout.items,
        updateTrackProperties: store.updateTrackProperties,
        removeTrack: store.removeTrack,
        setError,
    });
    useEffect(() => {
        const original = useCanvasStore.getState().finalizeZoneCreation;
        useCanvasStore.setState({ finalizeZoneCreation: zones.finalizeCreation });
        return () => useCanvasStore.setState({ finalizeZoneCreation: original });
    }, [zones.finalizeCreation]);
    useCanvasMountEffects(s.surfaceRef, s.setSurfaceSize);
    useCanvasUpdateEffects(canvasId, activeCanvas, currentProjectPath, s.setCursorPosition, s.setIsJumpDepthOpen, s.setJumpDepthDraft, store.updateCurveProperties, resolveFillOrder, s.fillOrderSeedRef);
    useCanvasCleanupEffects(s.setCanvasContextMenu);
    useTrackReorder({ engineRef, surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvas, activeCanvasId: canvasId, trackLayoutItems: trackLayout.items, reorderTrack: store.reorderTrack });
    const { handleTrackResizeStart } = useTrackResize({ activeCanvasId: canvasId, activeCanvas, updateTrackProperties: store.updateTrackProperties });
    const cb = useCanvasCallbacks({ activeCanvas, activeCanvasId: canvasId, activeDepthRange, primaryWellId, primaryWellName, nextCanvasName, selectedTrackContext: useSelectedTrackContext(activeCanvas, store.selectedTrackId), surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, engineRef, jumpDepthDraft: s.jumpDepthDraft, createCanvas: store.createCanvas, createCanvasFromTemplate: store.createCanvasFromTemplate, setActiveCanvas: store.setActiveCanvas, bindCanvasToView: (cid: string) => updateInstance({ canvasId: cid }), reorderTrack: store.reorderTrack, updatePrimaryViewport, setError, setCanvasContextMenu: s.setCanvasContextMenu, setIsJumpDepthOpen: s.setIsJumpDepthOpen, setJumpDepthDraft: s.setJumpDepthDraft });
    const kb = useCanvasKeyboard({ activeCanvas, activeCanvasId: canvasId, activeDepthRange, canvases: store.canvases, zoneCreationTrackId: store.zoneCreationTrackId, selectedTrackId: store.selectedTrackId, selectedTrack: useSelectedTrack(activeCanvas, store.selectedTrackId), selectedCurveContext: selCurveCtx, selectedCurveSubItem: store.selectedCurveSubItem, cursorDepth: store.cursorDepth, nextCanvasName, pendingAdditiveSelectRef: s.pendingAdditiveSelectRef, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, bindCanvasToView: (cid: string) => updateInstance({ canvasId: cid }), addTrack: store.addTrack, addCurveToTrack: store.addCurveToTrack, removeCurveFromTrack: store.removeCurveFromTrack, removeTrack: store.removeTrack, selectCurve: store.selectCurve, selectTrack: store.selectTrack, setZoneCreationExitPromptTrackId: store.setZoneCreationExitPromptTrackId, closePropertiesPanel: store.closePropertiesPanel, updatePrimaryViewport, setIsJumpDepthOpen: s.setIsJumpDepthOpen, setJumpDepthDraft: s.setJumpDepthDraft, applyCurveFill });
    const { onMouseDown } = useCanvasSurfaceHandlers({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvas, trackLayoutItems: trackLayout.items, zoomWithFactor, handleBaselineDragStart });
    const ctxMenuHandlers = useContextMenuHandlers({ activeCanvas, activeCanvasId: canvasId, activeDepthRange, primaryWellId, primaryWellName, nextCanvasName, selectedCurveContexts: selCurveCtxs, selectedCurvePairForBetween, canvasContextMenu: s.canvasContextMenu, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, bindCanvasToView: (cid: string) => updateInstance({ canvasId: cid }), addTrack: store.addTrack, updateTrackProperties: store.updateTrackProperties, saveCanvasesToDB: store.saveCanvasesToDB, toggleCrosshair: store.toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, beginZoneCreation: zones.beginZoneCreation, setError, clearCanvasContextMenu: cb.clearCanvasContextMenu });
    const emptyDropProps = { surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, engineRef, curveMetadataByWellRef, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, setActiveWell: store.setActiveWell, addTrack: store.addTrack, updateTrackProperties: store.updateTrackProperties, updatePanelViewport: store.updatePanelViewport, addCurveToTrack: store.addCurveToTrack, setError: setLocalError, onCanvasCreated: (cid: string) => updateInstance({ canvasId: cid }), nextCanvasName };
    const viewport = { surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, containerRef: s.containerRef, canvasMinWidth: trackLayout.totalWidth, activeCanvas, trackLayoutItems: trackLayout.items, isDragOver, onDragOver: handleDragOver, onDragLeave: handleDragLeave, onDrop: handleDrop, onContextMenu: cb.handleCanvasContextMenu, onKeyDown: kb.handleCanvasKeyDown, onMouseDown, handleTrackResizeStart, zonesOverlay: zones.zonesOverlay };
    const overlay = { loading, error, cursorDepth: store.cursorDepth ?? 0, cursorPosition: s.cursorPosition, tooltipValues, surfaceSize: s.surfaceSize, canvasContextMenu: s.canvasContextMenu, crosshairEnabled: store.crosshairEnabled, selectedCurveContexts: selCurveCtxs, selectedCurvePairForBetween, ctxMenuHandlers, isJumpDepthOpen: s.isJumpDepthOpen, activeCanvas, jumpDepthDraft: s.jumpDepthDraft, setJumpDepthDraft: s.setJumpDepthDraft, submitJumpToDepth: cb.submitJumpToDepth, zoneCreationMode: zones.zoneCreationMode };
    return { emptyDropProps, viewport, overlay };
}

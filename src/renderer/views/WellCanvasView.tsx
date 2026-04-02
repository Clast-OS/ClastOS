import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../shared/stores/appStore';
import { useProjectStore } from '../shared/stores/projectStore';
import { CanvasToolbar } from './CanvasToolbar';
import { CanvasViewport } from './CanvasViewport';
import { CanvasOverlay } from './CanvasOverlay';
import { useCanvasStoreSelectors } from '../features/canvas/hooks/useCanvasStoreSelectors';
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
import { usePropertiesPanelHandlers } from '../features/canvas/hooks/usePropertiesPanelHandlers';
import { useTrackReorder } from '../features/canvas/hooks/useTrackReorder';
import { useTrackResize } from '../features/canvas/hooks/useTrackResize';
import { useBaselineDrag } from '../features/canvas/hooks/useBaselineDrag';
import { useCurveFill, resolveReferenceFillDefaults, pixelToCurveValue } from '../features/canvas/hooks/useCurveFill';
import { useTrackLayout, useSelectedTrack, useSelectedTrackContext, useSelectedCurveContext, useSelectedCurveContexts, useSelectedCurvePairForBetween, useNextCanvasName, useTooltipValues } from './useCanvasViewSelectors';
import { useWellCanvasViewState } from './useWellCanvasViewState';

const WellCanvasView: React.FC<{ isVisible?: boolean }> = ({ isVisible = true }) => {
    const s = useWellCanvasViewState();
    const activeTheme = useAppStore((st) => st.activeTheme);
    const { selectedDepths, selectionColor } = useAppStore(useShallow((st) => ({ selectedDepths: st.selectedDepths, selectionColor: st.selectionColor })));
    const { currentProjectPath, activeProject } = useProjectStore(useShallow((st) => ({ currentProjectPath: st.currentProjectPath, activeProject: st.activeProject })));
    const store = useCanvasStoreSelectors();
    const activeCanvas = store.canvases.find((c) => c.canvasId === store.activeCanvasId) ?? null;

    const { curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion } = useCanvasData({ activeCanvasId: store.activeCanvasId, activeCanvas, currentProjectPath, removeCurveFromTrack: store.removeCurveFromTrack });
    const { primaryWellId, primaryWellName, activeDepthRange, updatePrimaryViewport } = useCanvasViewport({ activeCanvas, activeCanvasId: store.activeCanvasId, activeWellId: store.activeWellId, curveDataMapRef, curveDataVersion, wellDepthRangeByWellRef, updatePanelViewport: store.updatePanelViewport });
    const { engineRef } = useCanvasEngine({ containerRef: s.containerRef, pendingAdditiveSelectRef: s.pendingAdditiveSelectRef, setCursorPosition: s.setCursorPosition, activeTheme, activeWellId: store.activeWellId, activeCanvas, activeDepthRange, curveDataMapRef, curveDataVersion, selectedTrackId: store.selectedTrackId, selectedCurveInstanceId: store.selectedCurveInstanceId, selectedCurveInstanceIds: store.selectedCurveInstanceIds, unitSystem: activeProject?.unit_system ?? null, crosshairEnabled: store.crosshairEnabled, isVisible, selectedDepths, selectionColor, activeCanvasId: store.activeCanvasId, cursorDepth: store.cursorDepth });

    const trackLayout = useTrackLayout(activeCanvas);
    const selCurveCtx = useSelectedCurveContext(activeCanvas, store.selectedCurveInstanceId);
    const selCurveCtxs = useSelectedCurveContexts(activeCanvas, store.selectedCurveInstanceIds);
    const tooltipValues = useTooltipValues(activeCanvas, store.cursorDepth, store.crosshairEnabled, curveDataMapRef, curveDataVersion);

    const { isDragOver, handleDragOver, handleDragLeave, handleDrop } = useCanvasDragDrop({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, engineRef, curveMetadataByWellRef, activeCanvas, nextCanvasName: useNextCanvasName(store.canvases), createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, setActiveWell: store.setActiveWell, addTrack: store.addTrack, addCurveToTrack: store.addCurveToTrack, setError });
    const { resolveFillOrder, applyReferenceBaseline, zoomWithFactor, applyCurveFill, applyBetweenFill } = useCurveFill({ activeCanvasId: store.activeCanvasId, activeCanvas, activeDepthRange, curveDataMapRef, fillOrderSeedRef: s.fillOrderSeedRef, updateCurveProperties: store.updateCurveProperties, updatePrimaryViewport, setError });
    const { handleBaselineDragStart } = useBaselineDrag({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvasId: store.activeCanvasId, trackLayoutItems: trackLayout.items, pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, updateCurveProperties: store.updateCurveProperties });

    useCanvasMountEffects(s.surfaceRef, s.setSurfaceSize);
    useCanvasUpdateEffects(store.activeCanvasId, activeCanvas, currentProjectPath, s.setCursorPosition, s.setIsJumpDepthOpen, s.setJumpDepthDraft, store.updateCurveProperties, resolveFillOrder, s.fillOrderSeedRef);
    useCanvasCleanupEffects(s.setCanvasContextMenu);
    useTrackReorder({ engineRef, surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvas, activeCanvasId: store.activeCanvasId, trackLayoutItems: trackLayout.items, reorderTrack: store.reorderTrack });

    const cb = useCanvasCallbacks({ activeCanvas, activeCanvasId: store.activeCanvasId, activeDepthRange, primaryWellId, primaryWellName, nextCanvasName: useNextCanvasName(store.canvases), selectedTrackContext: useSelectedTrackContext(activeCanvas, store.selectedTrackId), surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, engineRef, jumpDepthDraft: s.jumpDepthDraft, createCanvas: store.createCanvas, createCanvasFromTemplate: store.createCanvasFromTemplate, setActiveCanvas: store.setActiveCanvas, reorderTrack: store.reorderTrack, updatePrimaryViewport, setError, setCanvasContextMenu: s.setCanvasContextMenu, setIsJumpDepthOpen: s.setIsJumpDepthOpen, setJumpDepthDraft: s.setJumpDepthDraft });
    const kb = useCanvasKeyboard({ activeCanvas, activeCanvasId: store.activeCanvasId, activeDepthRange, canvases: store.canvases, selectedTrackId: store.selectedTrackId, selectedTrack: useSelectedTrack(activeCanvas, store.selectedTrackId), selectedCurveContext: selCurveCtx, selectedCurveSubItem: store.selectedCurveSubItem, cursorDepth: store.cursorDepth, nextCanvasName: useNextCanvasName(store.canvases), pendingAdditiveSelectRef: s.pendingAdditiveSelectRef, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, addTrack: store.addTrack, addCurveToTrack: store.addCurveToTrack, removeCurveFromTrack: store.removeCurveFromTrack, removeTrack: store.removeTrack, selectCurve: store.selectCurve, selectTrack: store.selectTrack, closePropertiesPanel: store.closePropertiesPanel, updatePrimaryViewport, setIsJumpDepthOpen: s.setIsJumpDepthOpen, setJumpDepthDraft: s.setJumpDepthDraft, applyCurveFill });
    const { onWheel, onMouseDown } = useCanvasSurfaceHandlers({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvas, trackLayoutItems: trackLayout.items, zoomWithFactor, handleBaselineDragStart });

    const ctxMenuHandlers = useContextMenuHandlers({ activeCanvas, activeCanvasId: store.activeCanvasId, activeDepthRange, nextCanvasName: useNextCanvasName(store.canvases), selectedCurveContexts: selCurveCtxs, selectedCurvePairForBetween: useSelectedCurvePairForBetween(selCurveCtxs), canvasContextMenu: s.canvasContextMenu, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, addTrack: store.addTrack, saveCanvasesToDB: store.saveCanvasesToDB, toggleCrosshair: store.toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, setError, clearCanvasContextMenu: cb.clearCanvasContextMenu });
    const ppHandlers = usePropertiesPanelHandlers({ activeCanvas, selectedCurveContext: selCurveCtx, selectedTrack: useSelectedTrack(activeCanvas, store.selectedTrackId), selectedTrackContext: useSelectedTrackContext(activeCanvas, store.selectedTrackId), updateCurveProperties: store.updateCurveProperties, updateTrackProperties: store.updateTrackProperties, removeCurveFromTrack: store.removeCurveFromTrack, removeTrack: store.removeTrack, moveSelectedTrack: cb.moveSelectedTrack });

    return (
        <div className="flex flex-col h-full w-full bg-[#0D1117]">
            <CanvasToolbar canvases={store.canvases} activeCanvasId={store.activeCanvasId} saveStatusByCanvasId={store.saveStatusByCanvasId} onCreateCanvas={cb.handleCreateCanvas} onSelectCanvas={store.setActiveCanvas} onRenameCanvas={store.renameCanvas} onDeleteCanvas={store.deleteCanvas} onReorderCanvases={store.reorderCanvases} onSaveCanvas={(id) => id && void store.saveCanvasesToDB()} />
            <div className="flex-1 relative overflow-hidden flex flex-col">
                <CanvasViewport surfaceRef={s.surfaceRef} scrollRef={s.scrollRef} containerRef={s.containerRef} canvasWidth={Math.max(s.surfaceSize.width, trackLayout.totalWidth)} activeCanvas={activeCanvas} trackLayoutItems={trackLayout.items} isDragOver={isDragOver} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} onContextMenu={cb.handleCanvasContextMenu} onKeyDown={kb.handleCanvasKeyDown} onWheel={onWheel} onMouseDown={onMouseDown} handleTrackResizeStart={useTrackResize({ activeCanvasId: store.activeCanvasId, activeCanvas, updateTrackProperties: store.updateTrackProperties }).handleTrackResizeStart} />
                <CanvasOverlay loading={loading} error={error} cursorDepth={store.cursorDepth ?? 0} cursorPosition={s.cursorPosition} tooltipValues={tooltipValues} surfaceSize={s.surfaceSize} canvasContextMenu={s.canvasContextMenu} crosshairEnabled={store.crosshairEnabled} selectedCurveContexts={selCurveCtxs} selectedCurvePairForBetween={useSelectedCurvePairForBetween(selCurveCtxs)} ctxMenuHandlers={ctxMenuHandlers} isJumpDepthOpen={s.isJumpDepthOpen} activeCanvas={activeCanvas} jumpDepthDraft={s.jumpDepthDraft} setJumpDepthDraft={s.setJumpDepthDraft} submitJumpToDepth={cb.submitJumpToDepth} isPropertiesPanelOpen={store.isPropertiesPanelOpen} selectedCurveContext={selCurveCtx} selectedCurveSubItem={store.selectedCurveSubItem} selectedTrack={useSelectedTrack(activeCanvas, store.selectedTrackId)} selectedTrackContext={useSelectedTrackContext(activeCanvas, store.selectedTrackId)} selectedCurveData={selCurveCtx ? curveDataMapRef.current.get(selCurveCtx.curve.curveId) ?? null : null} selectedCurveMetadata={selCurveCtx ? curveMetadataByWellRef.current[selCurveCtx.curve.wellId]?.find((c) => c.curve_id === selCurveCtx.curve.curveId) ?? null : null} inspectorItem={store.inspectorItem} closePropertiesPanel={store.closePropertiesPanel} ppHandlers={ppHandlers} />
            </div>
        </div>
    );
};

export default WellCanvasView;

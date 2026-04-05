import { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../shared/stores/appStore';
import { useProjectStore } from '../shared/stores/projectStore';
import { CanvasViewport } from './CanvasViewport';
import { CanvasOverlay } from './CanvasOverlay';
import { useCanvasStoreSelectors } from '../features/canvas/hooks/useCanvasStoreSelectors';
import { useCanvasStore } from '../stores/canvasStore';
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
import { useCurveFill, resolveReferenceFillDefaults, pixelToCurveValue } from '../features/canvas/hooks/useCurveFill';
import { useTrackLayout, useSelectedTrack, useSelectedTrackContext, useSelectedCurveContext, useSelectedCurveContexts, useSelectedCurvePairForBetween, useNextCanvasName, useTooltipValues } from './useCanvasViewSelectors';
import { useWellCanvasViewState } from './useWellCanvasViewState';
import { usePlotInstance } from '../hooks/usePlotInstance';
import { usePlotInstanceStore } from '../stores/plotInstanceStore';
import type { PlotComponentProps } from '../plots/types';
import type { CanvasEngine } from '../features/canvas-engine/CanvasEngine';
import type { CurveOnTrack } from '../features/canvas-engine/models';

interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    display_defaults?: { color_hex: string; scale_min: number | null; scale_max: number | null; scale_type: 'linear' | 'log'; scale_reversed: boolean };
}

const EmptyStateWithDrop: React.FC<{
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    engineRef: React.RefObject<CanvasEngine | null>;
    curveMetadataByWellRef: React.RefObject<Record<string, CurveMetadata[]>>;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    setActiveWell: (wellId: string, wellName: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number) => string | null;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
    setError: (error: string | null) => void;
    onCanvasCreated: (canvasId: string) => void;
    nextCanvasName: string;
}> = ({ surfaceRef, scrollRef, engineRef, curveMetadataByWellRef, createCanvas, setActiveCanvas, setActiveWell, addTrack, addCurveToTrack, setError, onCanvasCreated, nextCanvasName }) => {
    const { handleDragOver, handleDragLeave, handleDrop } = useCanvasDragDrop({ surfaceRef, scrollRef, engineRef, curveMetadataByWellRef, activeCanvas: null, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, addCurveToTrack, setError, onCanvasCreated });
    return (
        <div 
            className="flex flex-col items-center justify-center h-full gap-3 text-slate-600 bg-[#0F1117]"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <p className="text-sm">Drop curves here to start</p>
            <p className="text-xs opacity-60">or double-click a well for auto-layout</p>
        </div>
    );
};

const WellCanvasView: React.FC<PlotComponentProps & { isVisible?: boolean }> = ({ documentId, config, onConfigChange, isVisible = true }) => {
    const { instance, updateInstance } = usePlotInstance({ documentId, config, onConfigChange }, 'well_canvas');
    const s = useWellCanvasViewState();
    const activeTheme = useAppStore((st) => st.activeTheme);
    const { selectedDepths, selectionColor } = useAppStore(useShallow((st) => ({ selectedDepths: st.selectedDepths, selectionColor: st.selectionColor })));
    const { currentProjectPath, activeProject } = useProjectStore(useShallow((st) => ({ currentProjectPath: st.currentProjectPath, activeProject: st.activeProject })));
    const store = useCanvasStoreSelectors();
    const hasLoadedRef = useRef(false);

    const engineRef = useRef<CanvasEngine | null>(null);
    const curveMetadataByWellRef = useRef<Record<string, CurveMetadata[]>>({});
    const [, setLocalError] = useState<string | null>(null);

    const canvasId = instance?.canvasId ?? null;

    useEffect(() => {
        if (!instance) return
        if (instance.canvasId) return
        if (hasLoadedRef.current) return
        hasLoadedRef.current = true

        if (store.canvases.length === 0) {
            useCanvasStore.getState().loadCanvasesFromDB().then(() => {
                const canvases = useCanvasStore.getState().canvases
                if (canvases.length > 0) {
                    const allInstances = usePlotInstanceStore.getState().instances
                    const usedIds = new Set(Object.values(allInstances).map(i => i.canvasId))
                    const free = canvases.find(c => !usedIds.has(c.canvasId))
                    if (free) updateInstance({ canvasId: free.canvasId })
                }
            })
            return
        }
        const allInstances = usePlotInstanceStore.getState().instances
        const usedIds = new Set(Object.values(allInstances).map(i => i.canvasId))
        const free = store.canvases.find(c => !usedIds.has(c.canvasId))
        updateInstance({ canvasId: free?.canvasId ?? store.canvases[0].canvasId })
    }, [])

    const activeCanvas = canvasId ? store.canvases.find((c) => c.canvasId === canvasId) ?? null : null;

    // ALL hooks called unconditionally — conditional return must come after
    const { curveDataMapRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion } = useCanvasData({ activeCanvasId: canvasId, activeCanvas, currentProjectPath, removeCurveFromTrack: store.removeCurveFromTrack });
    const { primaryWellId, primaryWellName, activeDepthRange, updatePrimaryViewport } = useCanvasViewport({ activeCanvas, activeCanvasId: canvasId, activeWellId: store.activeWellId, curveDataMapRef, curveDataVersion, wellDepthRangeByWellRef, updatePanelViewport: store.updatePanelViewport });
    useCanvasEngine({ containerRef: s.containerRef, pendingAdditiveSelectRef: s.pendingAdditiveSelectRef, setCursorPosition: s.setCursorPosition, activeTheme, activeWellId: store.activeWellId, activeCanvas, activeDepthRange, curveDataMapRef, curveDataVersion, selectedTrackId: store.selectedTrackId, selectedCurveInstanceId: store.selectedCurveInstanceId, selectedCurveInstanceIds: store.selectedCurveInstanceIds, unitSystem: activeProject?.unit_system ?? null, crosshairEnabled: store.crosshairEnabled, isVisible, selectedDepths, selectionColor, activeCanvasId: canvasId, cursorDepth: store.cursorDepth });

    const trackLayout = useTrackLayout(activeCanvas);
    const selCurveCtx = useSelectedCurveContext(activeCanvas, store.selectedCurveInstanceId);
    const selCurveCtxs = useSelectedCurveContexts(activeCanvas, store.selectedCurveInstanceIds);
    const tooltipValues = useTooltipValues(activeCanvas, store.cursorDepth, store.crosshairEnabled, curveDataMapRef, curveDataVersion);

    const { isDragOver, handleDragOver, handleDragLeave, handleDrop } = useCanvasDragDrop({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, engineRef, curveMetadataByWellRef, activeCanvas, nextCanvasName: useNextCanvasName(store.canvases), createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, setActiveWell: store.setActiveWell, addTrack: store.addTrack, addCurveToTrack: store.addCurveToTrack, setError, onCanvasCreated: (canvasId: string) => updateInstance({ canvasId }) });
    const { resolveFillOrder, applyReferenceBaseline, zoomWithFactor, applyCurveFill, applyBetweenFill } = useCurveFill({ activeCanvasId: canvasId, activeCanvas, activeDepthRange, curveDataMapRef, fillOrderSeedRef: s.fillOrderSeedRef, updateCurveProperties: store.updateCurveProperties, updatePrimaryViewport, setError });
    const { handleBaselineDragStart } = useBaselineDrag({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvasId: canvasId, trackLayoutItems: trackLayout.items, pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, updateCurveProperties: store.updateCurveProperties });

    useCanvasMountEffects(s.surfaceRef, s.setSurfaceSize);
    useCanvasUpdateEffects(canvasId, activeCanvas, currentProjectPath, s.setCursorPosition, s.setIsJumpDepthOpen, s.setJumpDepthDraft, store.updateCurveProperties, resolveFillOrder, s.fillOrderSeedRef);
    useCanvasCleanupEffects(s.setCanvasContextMenu);
    useTrackReorder({ engineRef, surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvas, activeCanvasId: canvasId, trackLayoutItems: trackLayout.items, reorderTrack: store.reorderTrack });

    const cb = useCanvasCallbacks({ activeCanvas, activeCanvasId: canvasId, activeDepthRange, primaryWellId, primaryWellName, nextCanvasName: useNextCanvasName(store.canvases), selectedTrackContext: useSelectedTrackContext(activeCanvas, store.selectedTrackId), surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, engineRef, jumpDepthDraft: s.jumpDepthDraft, createCanvas: store.createCanvas, createCanvasFromTemplate: store.createCanvasFromTemplate, setActiveCanvas: store.setActiveCanvas, reorderTrack: store.reorderTrack, updatePrimaryViewport, setError, setCanvasContextMenu: s.setCanvasContextMenu, setIsJumpDepthOpen: s.setIsJumpDepthOpen, setJumpDepthDraft: s.setJumpDepthDraft });
    const kb = useCanvasKeyboard({ activeCanvas, activeCanvasId: canvasId, activeDepthRange, canvases: store.canvases, selectedTrackId: store.selectedTrackId, selectedTrack: useSelectedTrack(activeCanvas, store.selectedTrackId), selectedCurveContext: selCurveCtx, selectedCurveSubItem: store.selectedCurveSubItem, cursorDepth: store.cursorDepth, nextCanvasName: useNextCanvasName(store.canvases), pendingAdditiveSelectRef: s.pendingAdditiveSelectRef, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, addTrack: store.addTrack, addCurveToTrack: store.addCurveToTrack, removeCurveFromTrack: store.removeCurveFromTrack, removeTrack: store.removeTrack, selectCurve: store.selectCurve, selectTrack: store.selectTrack, closePropertiesPanel: store.closePropertiesPanel, updatePrimaryViewport, setIsJumpDepthOpen: s.setIsJumpDepthOpen, setJumpDepthDraft: s.setJumpDepthDraft, applyCurveFill });
    const { onMouseDown } = useCanvasSurfaceHandlers({ surfaceRef: s.surfaceRef, scrollRef: s.scrollRef, activeCanvas, trackLayoutItems: trackLayout.items, zoomWithFactor, handleBaselineDragStart });

    const ctxMenuHandlers = useContextMenuHandlers({ activeCanvas, activeCanvasId: canvasId, activeDepthRange, nextCanvasName: useNextCanvasName(store.canvases), selectedCurveContexts: selCurveCtxs, selectedCurvePairForBetween: useSelectedCurvePairForBetween(selCurveCtxs), canvasContextMenu: s.canvasContextMenu, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, addTrack: store.addTrack, saveCanvasesToDB: store.saveCanvasesToDB, toggleCrosshair: store.toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, setError, clearCanvasContextMenu: cb.clearCanvasContextMenu });

    // Conditional return AFTER all hooks
    if (!canvasId) {
        return (
            <EmptyStateWithDrop
                surfaceRef={s.surfaceRef}
                scrollRef={s.scrollRef}
                engineRef={engineRef}
                curveMetadataByWellRef={curveMetadataByWellRef}
                createCanvas={store.createCanvas}
                setActiveCanvas={store.setActiveCanvas}
                setActiveWell={store.setActiveWell}
                addTrack={store.addTrack}
                addCurveToTrack={store.addCurveToTrack}
                setError={setLocalError}
                onCanvasCreated={(canvasId: string) => updateInstance({ canvasId })}
                nextCanvasName={useNextCanvasName(store.canvases)}
            />
        )
    }

    return (
        <div className="flex flex-col h-full w-full bg-[#0D1117]">
            <div className="flex-1 relative overflow-hidden flex flex-col">
                <CanvasViewport surfaceRef={s.surfaceRef} scrollRef={s.scrollRef} containerRef={s.containerRef} canvasWidth={Math.max(s.surfaceSize.width, trackLayout.totalWidth)} activeCanvas={activeCanvas} trackLayoutItems={trackLayout.items} isDragOver={isDragOver} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} onContextMenu={cb.handleCanvasContextMenu} onKeyDown={kb.handleCanvasKeyDown} onMouseDown={onMouseDown} handleTrackResizeStart={useTrackResize({ activeCanvasId: canvasId, activeCanvas, updateTrackProperties: store.updateTrackProperties }).handleTrackResizeStart} />
                <CanvasOverlay loading={loading} error={error} cursorDepth={store.cursorDepth ?? 0} cursorPosition={s.cursorPosition} tooltipValues={tooltipValues} surfaceSize={s.surfaceSize} canvasContextMenu={s.canvasContextMenu} crosshairEnabled={store.crosshairEnabled} selectedCurveContexts={selCurveCtxs} selectedCurvePairForBetween={useSelectedCurvePairForBetween(selCurveCtxs)} ctxMenuHandlers={ctxMenuHandlers} isJumpDepthOpen={s.isJumpDepthOpen} activeCanvas={activeCanvas} jumpDepthDraft={s.jumpDepthDraft} setJumpDepthDraft={s.setJumpDepthDraft} submitJumpToDepth={cb.submitJumpToDepth} />
            </div>
        </div>
    );
};

export default WellCanvasView;

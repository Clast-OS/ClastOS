import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../shared/stores/appStore';
import { useProjectStore } from '../shared/stores/projectStore';
import CanvasTabBar from '../features/canvas-engine/CanvasTabBar';
import CanvasContextMenu from './CanvasContextMenu';
import JumpDepthDialog from './JumpDepthDialog';
import CurveValueTooltip from '../features/canvas-engine/CurveValueTooltip';
import PropertiesPanel from '../features/canvas-engine/PropertiesPanel';
import CanvasEmptyState from './CanvasEmptyState';
import CanvasStatusOverlay from './CanvasStatusOverlay';
import { useCanvasStoreSelectors } from '../features/canvas/hooks/useCanvasStoreSelectors';
import { useCanvasData } from '../features/canvas/hooks/useCanvasData';
import { useCanvasViewport } from '../features/canvas/hooks/useCanvasViewport';
import { useCanvasEngine } from '../features/canvas/hooks/useCanvasEngine';
import { useCanvasEffects } from '../features/canvas/hooks/useCanvasEffects';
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
import type { CanvasContextMenuState } from '../features/canvas/hooks/useCanvasCallbacks';

interface WellCanvasViewProps { isVisible?: boolean; }

const WellCanvasView: React.FC<WellCanvasViewProps> = ({ isVisible = true }) => {
    const surfaceRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const pendingAdditiveSelectRef = useRef(false);
    const fillOrderSeedRef = useRef(1);
    const [cursorPosition, setCursorPosition] = useState<{ x: number; y: number } | null>(null);
    const [surfaceSize, setSurfaceSize] = useState({ width: 0, height: 0 });
    const [isJumpDepthOpen, setIsJumpDepthOpen] = useState(false);
    const [jumpDepthDraft, setJumpDepthDraft] = useState('');
    const [canvasContextMenu, setCanvasContextMenu] = useState<CanvasContextMenuState | null>(null);

    const activeTheme = useAppStore((s) => s.activeTheme);
    const { selectedDepths, selectionColor } = useAppStore(useShallow((s) => ({ selectedDepths: s.selectedDepths, selectionColor: s.selectionColor })));
    const { currentProjectPath, activeProject } = useProjectStore(useShallow((s) => ({ currentProjectPath: s.currentProjectPath, activeProject: s.activeProject })));
    const store = useCanvasStoreSelectors();
    const activeCanvas = store.canvases.find((c) => c.canvasId === store.activeCanvasId) ?? null;

    const { curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion } = useCanvasData({ activeCanvasId: store.activeCanvasId, activeCanvas, currentProjectPath, removeCurveFromTrack: store.removeCurveFromTrack });
    const { primaryWellId, primaryWellName, activeDepthRange, updatePrimaryViewport } = useCanvasViewport({ activeCanvas, activeCanvasId: store.activeCanvasId, activeWellId: store.activeWellId, curveDataMapRef, curveDataVersion, wellDepthRangeByWellRef, updatePanelViewport: store.updatePanelViewport });
    const { engineRef } = useCanvasEngine({ containerRef, pendingAdditiveSelectRef, setCursorPosition, activeTheme, activeWellId: store.activeWellId, activeCanvas, activeDepthRange, curveDataMapRef, curveDataVersion, selectedTrackId: store.selectedTrackId, selectedCurveInstanceId: store.selectedCurveInstanceId, selectedCurveInstanceIds: store.selectedCurveInstanceIds, unitSystem: activeProject?.unit_system ?? null, crosshairEnabled: store.crosshairEnabled, isVisible, selectedDepths, selectionColor, activeCanvasId: store.activeCanvasId, cursorDepth: store.cursorDepth });

    const trackLayout = useTrackLayout(activeCanvas);
    const selectedTrack = useSelectedTrack(activeCanvas, store.selectedTrackId);
    const selectedTrackContext = useSelectedTrackContext(activeCanvas, store.selectedTrackId);
    const selectedCurveContext = useSelectedCurveContext(activeCanvas, store.selectedCurveInstanceId);
    const selectedCurveContexts = useSelectedCurveContexts(activeCanvas, store.selectedCurveInstanceIds);
    const selectedCurvePairForBetween = useSelectedCurvePairForBetween(selectedCurveContexts);
    const nextCanvasName = useNextCanvasName(store.canvases);
    const tooltipValues = useTooltipValues(activeCanvas, store.cursorDepth, store.crosshairEnabled, curveDataMapRef, curveDataVersion);

    const { isDragOver, handleDragOver, handleDragLeave, handleDrop } = useCanvasDragDrop({ surfaceRef, scrollRef, engineRef, curveMetadataByWellRef, activeCanvas, nextCanvasName, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, setActiveWell: store.setActiveWell, addTrack: store.addTrack, addCurveToTrack: store.addCurveToTrack, setError });
    const { resolveFillOrder, applyReferenceBaseline, zoomWithFactor, applyCurveFill, applyBetweenFill } = useCurveFill({ activeCanvasId: store.activeCanvasId, activeCanvas, activeDepthRange, curveDataMapRef, fillOrderSeedRef, updateCurveProperties: store.updateCurveProperties, updatePrimaryViewport, setError });
    const { handleBaselineDragStart } = useBaselineDrag({ surfaceRef, scrollRef, activeCanvasId: store.activeCanvasId, trackLayoutItems: trackLayout.items, pixelToCurveValue, resolveReferenceFillDefaults, resolveFillOrder, updateCurveProperties: store.updateCurveProperties });

    useCanvasEffects({ surfaceRef, activeCanvasId: store.activeCanvasId, activeCanvas, currentProjectPath, setSurfaceSize, setCanvasContextMenu, setCursorPosition, setIsJumpDepthOpen, setJumpDepthDraft, updateCurveProperties: store.updateCurveProperties, resolveFillOrder, fillOrderSeedRef });
    useTrackReorder({ engineRef, surfaceRef, scrollRef, activeCanvas, activeCanvasId: store.activeCanvasId, trackLayoutItems: trackLayout.items, reorderTrack: store.reorderTrack });

    const { handleCreateCanvas, handleCanvasContextMenu, clearCanvasContextMenu, moveSelectedTrack, submitJumpToDepth } = useCanvasCallbacks({ activeCanvas, activeCanvasId: store.activeCanvasId, activeDepthRange, primaryWellId, primaryWellName, nextCanvasName, selectedTrackContext, surfaceRef, scrollRef, engineRef, jumpDepthDraft, createCanvas: store.createCanvas, createCanvasFromTemplate: store.createCanvasFromTemplate, setActiveCanvas: store.setActiveCanvas, reorderTrack: store.reorderTrack, updatePrimaryViewport, setError, setCanvasContextMenu, setIsJumpDepthOpen, setJumpDepthDraft });
    const { handleCanvasKeyDown } = useCanvasKeyboard({ activeCanvas, activeCanvasId: store.activeCanvasId, activeDepthRange, canvases: store.canvases, selectedTrackId: store.selectedTrackId, selectedTrack, selectedCurveContext, selectedCurveSubItem: store.selectedCurveSubItem, cursorDepth: store.cursorDepth, nextCanvasName, pendingAdditiveSelectRef, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, addTrack: store.addTrack, addCurveToTrack: store.addCurveToTrack, removeCurveFromTrack: store.removeCurveFromTrack, removeTrack: store.removeTrack, selectCurve: store.selectCurve, selectTrack: store.selectTrack, closePropertiesPanel: store.closePropertiesPanel, updatePrimaryViewport, setIsJumpDepthOpen, setJumpDepthDraft, applyCurveFill });
    const { handleTrackResizeStart } = useTrackResize({ activeCanvasId: store.activeCanvasId, activeCanvas, updateTrackProperties: store.updateTrackProperties });
    const { onWheel, onMouseDown } = useCanvasSurfaceHandlers({ surfaceRef, scrollRef, activeCanvas, trackLayoutItems: trackLayout.items, zoomWithFactor, handleBaselineDragStart });

    const ctxMenuHandlers = useContextMenuHandlers({ activeCanvas, activeCanvasId: store.activeCanvasId, activeDepthRange, nextCanvasName, selectedCurveContexts, selectedCurvePairForBetween, canvasContextMenu, createCanvas: store.createCanvas, setActiveCanvas: store.setActiveCanvas, addTrack: store.addTrack, saveCanvasesToDB: store.saveCanvasesToDB, toggleCrosshair: store.toggleCrosshair, zoomWithFactor, updatePrimaryViewport, applyCurveFill, applyReferenceBaseline, applyBetweenFill, setError, clearCanvasContextMenu });
    const ppHandlers = usePropertiesPanelHandlers({ activeCanvas, selectedCurveContext, selectedTrack, selectedTrackContext, updateCurveProperties: store.updateCurveProperties, updateTrackProperties: store.updateTrackProperties, removeCurveFromTrack: store.removeCurveFromTrack, removeTrack: store.removeTrack, moveSelectedTrack });

    const selectedCurveData = selectedCurveContext ? curveDataMapRef.current.get(selectedCurveContext.curve.curveId) ?? null : null;
    const selectedCurveMetadata = selectedCurveContext ? curveMetadataByWellRef.current[selectedCurveContext.curve.wellId]?.find((c) => c.curve_id === selectedCurveContext.curve.curveId) ?? null : null;
    const canvasWidth = Math.max(surfaceSize.width, trackLayout.totalWidth);

    return (
        <div className="flex flex-col h-full w-full bg-[#0D1117]">
            <CanvasTabBar canvases={store.canvases} activeCanvasId={store.activeCanvasId} saveStatusByCanvasId={store.saveStatusByCanvasId} onCreateCanvas={handleCreateCanvas} onSelectCanvas={store.setActiveCanvas} onRenameCanvas={store.renameCanvas} onDeleteCanvas={store.deleteCanvas} onReorderCanvases={store.reorderCanvases} onSaveCanvas={(id) => { if (id) void store.saveCanvasesToDB(); }} />
            <div ref={surfaceRef} className="flex-1 relative overflow-hidden" tabIndex={0} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} onContextMenu={handleCanvasContextMenu} onKeyDown={handleCanvasKeyDown} onWheel={onWheel} onMouseDown={onMouseDown}>
                <div ref={scrollRef} className="absolute inset-0 overflow-x-auto overflow-y-hidden">
                    <div className="relative h-full" style={{ width: `${canvasWidth}px` }}>
                        <div ref={containerRef} className="absolute inset-0" />
                        {activeCanvas && trackLayout.items.map((item) => (
                            <div key={`resize-${item.trackId}`} className="absolute top-0 h-full w-[6px] cursor-col-resize" style={{ left: item.x + item.width - 3 }} onMouseDown={(e) => handleTrackResizeStart(item.panelId, item.trackId, e)} />
                        ))}
                    </div>
                </div>
                {!activeCanvas && <CanvasEmptyState />}
                {activeCanvas && activeCanvas.panels.every((p) => p.tracks.length === 0) && (
                    <div className={`absolute inset-0 flex flex-col items-center justify-center transition-colors ${isDragOver ? 'bg-[#3B82F6]/5' : 'bg-transparent'}`}>
                        <div className="w-14 h-14 rounded-full bg-[#161B22] flex items-center justify-center"><Plus size={28} className={isDragOver ? 'text-[#3B82F6]' : 'text-[#2D3748]'} /></div>
                    </div>
                )}
                <CanvasStatusOverlay loading={loading} error={error} cursorDepth={store.cursorDepth} />
                <CurveValueTooltip depth={store.cursorDepth} position={cursorPosition} values={tooltipValues} containerWidth={surfaceSize.width} containerHeight={surfaceSize.height} />
                {canvasContextMenu && <CanvasContextMenu x={canvasContextMenu.x} y={canvasContextMenu.y} crosshairEnabled={store.crosshairEnabled} showCurveFillActions={selectedCurveContexts.length === 1} showBetweenFillAction={selectedCurvePairForBetween !== null} {...ctxMenuHandlers} />}
                {isJumpDepthOpen && activeCanvas && <JumpDepthDialog value={jumpDepthDraft} onChange={setJumpDepthDraft} onSubmit={submitJumpToDepth} />}
                {store.isPropertiesPanelOpen && <PropertiesPanel curve={selectedCurveContext?.curve ?? null} subItem={store.selectedCurveSubItem} track={selectedCurveContext?.track ?? selectedTrack} curveData={selectedCurveData} curveMetadata={selectedCurveMetadata ? { datasetName: selectedCurveMetadata.dataset_name, pointCount: selectedCurveMetadata.point_count, depthFrom: selectedCurveMetadata.depth_from, depthTo: selectedCurveMetadata.depth_to } : null} projectCurve={store.inspectorItem?.type === 'projectCurve' ? store.inspectorItem.curve : null} projectDataset={store.inspectorItem?.type === 'projectDataset' ? store.inspectorItem.dataset : null} projectWell={store.inspectorItem?.type === 'projectWell' ? store.inspectorItem.well : null} onClose={store.closePropertiesPanel} {...ppHandlers} curveIndex={selectedCurveContext ? selectedCurveContext.track.curves.findIndex((c) => c.instanceId === selectedCurveContext.curve.instanceId) : undefined} totalCurves={selectedCurveContext?.track.curves.length} />}
            </div>
        </div>
    );
};

export default WellCanvasView;

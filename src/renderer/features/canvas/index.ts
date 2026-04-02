// ── canvas hooks public API ─────────────────────────────────────────────────
// These hooks orchestrate the canvas-engine rendering layer and are consumed
// exclusively by WellCanvasView. Import from this barrel, not from hooks/*.

export { useCanvasEngine } from './hooks/useCanvasEngine';
export { useCanvasData } from './hooks/useCanvasData';
export { useCanvasViewport } from './hooks/useCanvasViewport';
export { useCanvasKeyboard } from './hooks/useCanvasKeyboard';
export { useCanvasDragDrop } from './hooks/useCanvasDragDrop';
export { useTrackResize } from './hooks/useTrackResize';
export { useTrackReorder } from './hooks/useTrackReorder';
export type { TrackLayoutItem as TrackReorderTrackLayoutItem, CanvasLike, UseTrackReorderParams } from './hooks/useTrackReorderTypes';
export { useBaselineDrag } from './hooks/useBaselineDrag';
export type { TrackLayoutItem as BaselineDragTrackLayoutItem, UseBaselineDragParams } from './hooks/useBaselineDragTypes';
export type { ContextMenuState, UseContextMenuHandlersParams } from './hooks/useContextMenuHandlersTypes';
export { useCurveFill } from './hooks/useCurveFill';
export { useTrackLayout, useSelectedTrack, useSelectedTrackContext, useSelectedCurveContext, useSelectedCurveContexts, useSelectedCurvePairForBetween, useNextCanvasName, useTooltipValues } from './hooks/useCanvasSelectors';
export type { TrackLayoutItem, TrackLayout } from './hooks/useCanvasSelectors';
export { useCanvasMountEffects } from './hooks/useCanvasMountEffects';
export { useCanvasCallbacks } from './hooks/useCanvasCallbacks';
export { useContextMenuHandlers } from './hooks/useContextMenuHandlers';
export { usePropertiesPanelHandlers } from './hooks/usePropertiesPanelHandlers';
export { useCanvasStoreSelectors } from './hooks/useCanvasStoreSelectors';

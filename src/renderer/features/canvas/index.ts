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
export { useBaselineDrag } from './hooks/useBaselineDrag';
export { useCurveFill } from './hooks/useCurveFill';
export { useCanvasSelectors } from './hooks/useCanvasSelectors';
export { useCanvasEffects } from './hooks/useCanvasEffects';
export { useCanvasCallbacks } from './hooks/useCanvasCallbacks';
export { useContextMenuHandlers } from './hooks/useContextMenuHandlers';
export { usePropertiesPanelHandlers } from './hooks/usePropertiesPanelHandlers';
export { useCanvasStoreSelectors } from './hooks/useCanvasStoreSelectors';

import { create } from 'zustand';
import { createDocumentSlice } from './slices/canvasDocumentSlice';
import { createTemplateSlice } from './slices/canvasTemplateSlice';
import { createPersistenceSlice } from './slices/canvasPersistenceSlice';
import { createSelectionSlice } from './slices/canvasSelectionSlice';
import { createInspectorSlice } from './slices/canvasInspectorSlice';
import { createTrackSlice, createCurveOnTrackSlice, createPropertiesSlice } from './slices/canvasTrackSlice';
import { createViewportSlice } from './slices/canvasViewportSlice';

// Re-export all types so existing consumer imports remain unchanged
export type { CanvasState } from './slices/canvasStore.types';
export type { ViewportState } from './slices/canvasStore.types';
export type {
    ProjectCurveInspector,
    ProjectDatasetInspector,
    ProjectWellInspector,
    InspectorItem,
    LinkedSelectionState,
} from './slices/canvasStore.types';

// Re-export slice types for consumers that may need them
export type { DocumentSlice } from './slices/canvasDocumentSlice';
export type { TemplateSlice } from './slices/canvasTemplateSlice';
export type { PersistenceSlice } from './slices/canvasPersistenceSlice';
export type { SelectionSlice } from './slices/canvasSelectionSlice';
export type { InspectorSlice } from './slices/canvasInspectorSlice';
export type { TrackSlice } from './slices/canvasTrackSlice';
export type { ViewportSlice } from './slices/canvasViewportSlice';

import type { CanvasStateWithMethods } from './slices/canvasStore.types';

export const useCanvasStore = create<CanvasStateWithMethods>()((...a) => ({
    ...createDocumentSlice(...a),
    ...createTemplateSlice(...a),
    ...createPersistenceSlice(...a),
    ...createSelectionSlice(...a),
    ...createInspectorSlice(...a),
    ...createTrackSlice(...a),
    ...createCurveOnTrackSlice(...a),
    ...createPropertiesSlice(...a),
    ...createViewportSlice(...a),
}) as CanvasStateWithMethods);

import { create } from 'zustand'
import { createDocumentSlice } from '../../stores/slices/canvasDocumentSlice'
import { createInspectorSlice } from '../../stores/slices/canvasInspectorSlice'
import { createPersistenceSlice } from '../../stores/slices/canvasPersistenceSlice'
import { createSelectionSlice } from '../../stores/slices/canvasSelectionSlice'
import { createTemplateSlice } from '../../stores/slices/canvasTemplateSlice'
import { createCurveOnTrackSlice, createPropertiesSlice, createTrackSlice } from '../../stores/slices/canvasTrackSlice'
import { createViewportSlice } from '../../stores/slices/canvasViewportSlice'
import type { CanvasStateWithMethods } from '../../stores/slices/canvasStore.types'

export type { CanvasState, ViewportState } from '../../stores/slices/canvasStore.types'
export type {
  InspectorItem,
  LinkedSelectionState,
  ProjectCurveInspector,
  ProjectDatasetInspector,
  ProjectWellInspector,
} from '../../stores/slices/canvasStore.types'
export type { DocumentSlice } from '../../stores/slices/canvasDocumentSlice'
export type { InspectorSlice } from '../../stores/slices/canvasInspectorSlice'
export type { PersistenceSlice } from '../../stores/slices/canvasPersistenceSlice'
export type { SelectionSlice } from '../../stores/slices/canvasSelectionSlice'
export type { TemplateSlice } from '../../stores/slices/canvasTemplateSlice'
export type { TrackSlice } from '../../stores/slices/canvasTrackSlice'
export type { ViewportSlice } from '../../stores/slices/canvasViewportSlice'

export const useCanvasStore = create<CanvasStateWithMethods>()((...args) => ({
  ...createDocumentSlice(...args),
  ...createTemplateSlice(...args),
  ...createPersistenceSlice(...args),
  ...createSelectionSlice(...args),
  ...createInspectorSlice(...args),
  ...createTrackSlice(...args),
  ...createCurveOnTrackSlice(...args),
  ...createPropertiesSlice(...args),
  ...createViewportSlice(...args),
}) as CanvasStateWithMethods)

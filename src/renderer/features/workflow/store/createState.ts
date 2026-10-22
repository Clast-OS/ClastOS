import type { StateCreator } from 'zustand'
import { createEdgeActions } from './createEdgeActions'
import { createNodeCanvasActions } from './createNodeCanvasActions'
import { createNodeRuntimeActions } from './createNodeRuntimeActions'
import { createNodeStructureActions } from './createNodeStructureActions'
import { createSelectors } from './createSelectors'
import { createUiActions } from './createUiActions'
import { createWorkflowActions } from './createWorkflowActions'
import type { WorkflowStore } from './types'

export const createWorkflowStoreState: StateCreator<WorkflowStore, [], [], WorkflowStore> = (set, get) => ({
  workflows: [],
  activeWorkflowId: null,
  ...createWorkflowActions(set, get),
  ...createNodeStructureActions(set, get),
  ...createNodeRuntimeActions(set, get),
  ...createNodeCanvasActions(set, get),
  ...createEdgeActions(set, get),
  ...createUiActions(set),
  ...createSelectors(set, get),
})

import type { Workflow } from '../editor/types'
import { DEFAULT_NODE_WIDTH_PX } from './constants'
import { now, touch, updateWorkflow } from './helpers'
import { normalizeWorkflow } from './normalize'
import type { GetWorkflowStore, SetWorkflowStore, WorkflowStoreWorkflowActions } from './types'

export function createWorkflowActions(set: SetWorkflowStore, _get: GetWorkflowStore): WorkflowStoreWorkflowActions {
  return {
    createWorkflow: (name) => {
      const timestamp = now()
      const workflow: Workflow = { id: crypto.randomUUID(), name, nodes: [], edges: [], lastNodeWidthPx: DEFAULT_NODE_WIDTH_PX, globalExecutionMode: 'eager', createdAt: timestamp, modifiedAt: timestamp }
      set((state) => ({ workflows: [...state.workflows, workflow] }))
      return workflow.id
    },
    deleteWorkflow: (id) => set((state) => ({ workflows: state.workflows.filter((workflow) => workflow.id !== id), activeWorkflowId: state.activeWorkflowId === id ? null : state.activeWorkflowId })),
    renameWorkflow: (id, name) => set((state) => ({ workflows: updateWorkflow(state.workflows, id, (workflow) => touch(workflow, { name })) })),
    upsertWorkflow: (workflow) => set((state) => {
      const next = normalizeWorkflow(workflow)
      const exists = state.workflows.some((entry) => entry.id === next.id)
      return { workflows: exists ? state.workflows.map((entry) => (entry.id === next.id ? next : entry)) : [...state.workflows, next] }
    }),
    setActiveWorkflow: (id) => set((state) => state.activeWorkflowId === id ? state : { activeWorkflowId: id }),
  }
}

import type { GetWorkflowStore, SetWorkflowStore, WorkflowStoreNodeActions } from './types'
import { touch, updateWorkflow } from './helpers'

export function createNodeCanvasActions(set: SetWorkflowStore, _get: GetWorkflowStore): Pick<WorkflowStoreNodeActions, 'setNodeOutputConfig' | 'setNodeCanvasState' | 'setNodeCanvasId'> {
  return {
    setNodeOutputConfig: (workflowId, nodeId, config) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, outputConfig: config } : node) })) })),
    setNodeCanvasState: (workflowId, nodeId, state) => set((store) => ({ workflows: updateWorkflow(store.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, canvasState: state } : node) })) })),
    setNodeCanvasId: (workflowId, nodeId, canvasId) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, canvasId, canvasState: canvasId ? 'open' : 'none' } : node) })) })),
  }
}

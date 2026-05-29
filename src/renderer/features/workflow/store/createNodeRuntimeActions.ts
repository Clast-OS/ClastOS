import type { WorkflowStoreNodeActions, GetWorkflowStore, SetWorkflowStore } from './types'
import { getGlobalMode, now, touch, updateWorkflow } from './helpers'

export function createNodeRuntimeActions(set: SetWorkflowStore, get: GetWorkflowStore): Pick<WorkflowStoreNodeActions, 'updateNodeStatus' | 'updateNodeOutputs' | 'applyNodeExecutionResult' | 'setNodeExecutionMode' | 'setAllNodesExecutionMode'> {
  return {
    updateNodeStatus: (workflowId, nodeId, status, error = null) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, status, error, lastExecutedAt: status === 'done' ? now() : node.lastExecutedAt } : node) })) })),
    updateNodeOutputs: (workflowId, nodeId, outputs) => {
      const executedAt = now()
      set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, outputs, error: null, status: 'done', lastExecutedAt: executedAt } : node) })) }))
      get().markDownstreamStale(workflowId, nodeId)
    },
    applyNodeExecutionResult: (workflowId, nodeId, outputs) => {
      const executedAt = now()
      set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, outputs, error: null, status: 'done', lastExecutedAt: executedAt } : node) })) }))
    },
    setNodeExecutionMode: (workflowId, nodeId, mode) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
      const nodes = workflow.nodes.map((node) => node.id === nodeId ? { ...node, executionMode: mode } : node)
      return touch(workflow, { nodes, globalExecutionMode: getGlobalMode(nodes) })
    }) })),
    setAllNodesExecutionMode: (workflowId, mode) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
      const nodes = workflow.nodes.map((node) => ({ ...node, executionMode: mode }))
      return touch(workflow, { nodes, globalExecutionMode: mode })
    }) })),
  }
}

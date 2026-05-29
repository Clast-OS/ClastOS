import { getDefaultNodeConfig } from '../../workflow/nodes'
import type { WorkflowNode } from '../../workflow/types'
import { DEFAULT_NODE_WIDTH_PX, DEFAULT_OUTPUT_CONFIG, clampNodeWidth } from './constants'
import { getGlobalMode, touch, updateWorkflow } from './helpers'
import type { GetWorkflowStore, SetWorkflowStore, WorkflowStoreNodeActions } from './types'

export function createNodeStructureActions(set: SetWorkflowStore, get: GetWorkflowStore): Pick<WorkflowStoreNodeActions, 'addNode' | 'removeNode' | 'updateNodePosition' | 'setNodeWidthPx' | 'updateNodeConfig'> {
  return {
    addNode: (workflowId, type, position, config = {}) => {
      const workflow = get().getWorkflow(workflowId)
      const node: WorkflowNode = { id: crypto.randomUUID(), type, position, widthPx: workflow?.lastNodeWidthPx ?? DEFAULT_NODE_WIDTH_PX, config: { ...getDefaultNodeConfig(type), ...config }, executionMode: 'eager', status: 'idle', error: null, outputs: {}, outputConfig: { ...DEFAULT_OUTPUT_CONFIG }, canvasState: 'none', canvasId: null, lastExecutedAt: null }
      set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (entry) => touch(entry, { nodes: [...entry.nodes, node], globalExecutionMode: getGlobalMode([...entry.nodes, node]) })) }))
      return node.id
    },
    removeNode: (workflowId, nodeId) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
      const nodes = workflow.nodes.filter((node) => node.id !== nodeId)
      const edges = workflow.edges.filter((edge) => edge.sourceNodeId !== nodeId && edge.targetNodeId !== nodeId)
      return touch(workflow, { nodes, edges, globalExecutionMode: getGlobalMode(nodes) })
    }) })),
    updateNodePosition: (workflowId, nodeId, position) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, position } : node) })) })),
    setNodeWidthPx: (workflowId, nodeId, widthPx) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { lastNodeWidthPx: clampNodeWidth(widthPx), nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, widthPx: clampNodeWidth(widthPx) } : node) })) })),
    updateNodeConfig: (workflowId, nodeId, config) => { set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { nodes: workflow.nodes.map((node) => node.id === nodeId ? { ...node, config, status: 'stale', error: null } : node) })) })); get().markDownstreamStale(workflowId, nodeId) },
  }
}

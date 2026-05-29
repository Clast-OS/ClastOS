import { downstreamIds } from './graph'
import { touch, updateWorkflow } from './helpers'
import type { GetWorkflowStore, SetWorkflowStore, WorkflowStoreGraphActions, WorkflowStoreNodeActions } from './types'

export function createEdgeActions(set: SetWorkflowStore, _get: GetWorkflowStore): WorkflowStoreGraphActions & Pick<WorkflowStoreNodeActions, 'markDownstreamStale'> {
  return {
    markDownstreamStale: (workflowId, nodeId) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
      const staleIds = downstreamIds(workflow, nodeId)
      if (staleIds.size === 0) return workflow
      return touch(workflow, { nodes: workflow.nodes.map((node) => staleIds.has(node.id) ? { ...node, status: 'stale' } : node) })
    }) })),
    addEdge: (workflowId, edge) => {
      const nextEdge = { id: crypto.randomUUID(), ...edge }
      set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { edges: [...workflow.edges, nextEdge] })) }))
      return nextEdge.id
    },
    removeEdge: (workflowId, edgeId) => set((state) => ({ workflows: updateWorkflow(state.workflows, workflowId, (workflow) => touch(workflow, { edges: workflow.edges.filter((edge) => edge.id !== edgeId) })) })),
  }
}

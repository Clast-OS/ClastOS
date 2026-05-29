import { downstreamIds, getTopologicalOrder } from './graph'
import type { GetWorkflowStore, SetWorkflowStore, WorkflowStoreSelectors } from './types'

export function createSelectors(_set: SetWorkflowStore, get: GetWorkflowStore): WorkflowStoreSelectors {
  return {
    getWorkflow: (id) => get().workflows.find((workflow) => workflow.id === id),
    getActiveWorkflow: () => { const activeWorkflowId = get().activeWorkflowId; return activeWorkflowId ? get().getWorkflow(activeWorkflowId) : undefined },
    getNode: (workflowId, nodeId) => get().getWorkflow(workflowId)?.nodes.find((node) => node.id === nodeId),
    getDownstreamNodes: (workflowId, nodeId) => { const workflow = get().getWorkflow(workflowId); if (!workflow) return []; const ids = downstreamIds(workflow, nodeId); return workflow.nodes.filter((node) => ids.has(node.id)) },
    getTopologicalOrder: (workflowId) => { const workflow = get().getWorkflow(workflowId); return workflow ? getTopologicalOrder(workflow) : [] },
    getStaleNodes: (workflowId) => get().getWorkflow(workflowId)?.nodes.filter((node) => node.status === 'stale') ?? [],
    getEagerStaleNodes: (workflowId) => get().getWorkflow(workflowId)?.nodes.filter((node) => node.status === 'stale' && node.executionMode === 'eager') ?? [],
  }
}

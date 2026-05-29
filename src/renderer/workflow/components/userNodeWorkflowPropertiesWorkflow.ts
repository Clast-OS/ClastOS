import { useWorkflowStore } from '../../stores/workflowStore'

export function resetUserNodeWorkflowState() {
  useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
}

export function createNode(type: string, config: Record<string, unknown> = {}) {
  const state = useWorkflowStore.getState()
  const workflowId = state.createWorkflow('Workflow')
  const nodeId = state.addNode(workflowId, type, { x: 0, y: 0 }, config)
  return { state, workflowId, nodeId }
}

export function createScopedNode(type: string) {
  const state = useWorkflowStore.getState()
  const workflowId = state.createWorkflow('Workflow')
  const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
  const nodeId = state.addNode(workflowId, type, { x: 0, y: 0 })
  state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
  return { state, workflowId, scopeId, nodeId }
}

export function setScopeOutput(state: ReturnType<typeof useWorkflowStore.getState>, workflowId: string, scopeId: string, selection: unknown, requirement: unknown, resolved: unknown[], requirements?: unknown[]) {
  state.updateNodeConfig(workflowId, scopeId, requirements ? { selection, requirement, requirements } : { selection, requirement })
  state.updateNodeOutputs(workflowId, scopeId, {
    scope: { contract_version: requirements ? '1.1' : '1.0', node: 'scope', emitted_at: '2026-05-06T00:00:00.000Z', requirement, requirements, selection, resolved, readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' },
  })
}

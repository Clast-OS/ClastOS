import { vi } from 'vitest'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import { clearUserNodeCache, rememberUserNode } from '../../features/user-nodes/userNodeRegistryCache'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

export const runCalls: Array<[string, string | undefined]> = []
export const apiState = { nodes: [] as UserNodeRecord[] }

vi.mock('../runWorkflow', () => ({
  runWorkflow: async (workflowId: string, nodeId?: string) => { runCalls.push([workflowId, nodeId]) },
}))

vi.mock('../../features/user-nodes/api', () => ({
  listUserNodes: async () => apiState.nodes,
  warmUserNode: async () => undefined,
}))

export function resetUserNodeWorkflowPropertiesTestState() {
  document.body.innerHTML = ''
  apiState.nodes = []
  runCalls.length = 0
  vi.useRealTimers()
}

export function seedUserNode(cached: UserNodeRecord, apiNode: UserNodeRecord = cached) {
  clearUserNodeCache()
  rememberUserNode(cached)
  apiState.nodes = [apiNode]
}

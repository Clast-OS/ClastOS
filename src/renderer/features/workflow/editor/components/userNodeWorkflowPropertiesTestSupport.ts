import { vi } from 'vitest'
import type { UserNodeRecord } from '../../../user-nodes/types'
import type { UserNodeRunResult } from '../../../user-nodes/types'
import { clearUserNodeCache, rememberUserNode } from '../../../user-nodes/userNodeRegistryCache'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

export const runCalls: Array<[string, string | undefined]> = []
export const scopedRunCalls: Array<[string, Record<string, unknown>]> = []
export const apiState = { nodes: [] as UserNodeRecord[] }
export const scopedRunResult: { value: UserNodeRunResult } = {
  value: {
    node_id: 'user-node',
    status: 'done',
    outputs: { summary: { ok: true } },
    duration_ms: 1,
    validation_errors: [],
    persisted_outputs: [],
  },
}

vi.mock('../runWorkflow', () => ({
  runWorkflow: async (workflowId: string, nodeId?: string) => { runCalls.push([workflowId, nodeId]) },
}))

vi.mock('../../../user-nodes/api', () => ({
  listUserNodes: async () => apiState.nodes,
  warmUserNode: async () => undefined,
  runScopedAndPersistUserNode: async (nodeId: string, payload: Record<string, unknown>) => {
    scopedRunCalls.push([nodeId, payload])
    return { ...scopedRunResult.value, node_id: nodeId }
  },
}))

export function resetUserNodeWorkflowPropertiesTestState() {
  document.body.innerHTML = ''
  apiState.nodes = []
  runCalls.length = 0
  scopedRunCalls.length = 0
  scopedRunResult.value = {
    node_id: 'user-node',
    status: 'done',
    outputs: { summary: { ok: true } },
    duration_ms: 1,
    validation_errors: [],
    persisted_outputs: [],
  }
  vi.useRealTimers()
}

export function seedUserNode(cached: UserNodeRecord, apiNode: UserNodeRecord = cached) {
  clearUserNodeCache()
  rememberUserNode(cached)
  apiState.nodes = [apiNode]
}

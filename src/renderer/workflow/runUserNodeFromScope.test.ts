// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { userNodeFixture } from '../features/user-nodes/userNodeTestFixture'
import { clearUserNodeCache, rememberUserNode } from '../features/user-nodes/userNodeRegistryCache'
import { useProjectStore } from '../shared/stores/projectStore'
import { useWorkflowStore } from '../stores/workflowStore'
import { runUserNodeFromScope } from './runUserNodeFromScope'

let scopedResult: unknown = null
const scopedCalls: Array<[string, { scope: { resolved: Array<{ curve_id: string }> }; params?: Record<string, unknown>; curveName?: string | null }]> = []

vi.mock('../features/user-nodes/api', () => ({
  runScopedAndPersistUserNode: async (nodeId: string, payload: { scope: { resolved: Array<{ curve_id: string }> }; params?: Record<string, unknown>; curveName?: string | null }) => {
    scopedCalls.push([nodeId, payload])
    return scopedResult
  },
}))

describe('runUserNodeFromScope', () => {
  beforeEach(() => {
    scopedCalls.length = 0
    scopedResult = null
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => undefined })
    clearUserNodeCache()
  })

  it('runs user nodes directly from current scope output', async () => {
    rememberUserNode({ ...userNodeFixture, id: 'sp_user', inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }] })
    scopedResult = { node_id: 'sp_user', status: 'done', outputs: { summary: { ok: true } }, console: null, traceback: null, duration_ms: 8, validation_errors: [], persisted_outputs: [] }
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:sp_user', { x: 0, y: 0 }, { autoRun: true, params: { cutoff: 12 }, curveName: 'VSH_FAST' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    const requirement = { axis: 'measurement' as const, value: 'sp', source: 'user_node_hint' as const }
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['SP'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    state.updateNodeConfig(workflowId, scopeId, { selection, requirement, requirements: [requirement] })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { contract_version: '1.1', node: 'scope', emitted_at: '2026-05-10T00:00:00.000Z', requirement, requirements: [requirement], selection, readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready', resolved: [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'gr1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1, 3], zones: [] },
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'sp1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1, 3], zones: [] },
    ] } })
    const fastPath = await runUserNodeFromScope(workflowId, nodeId)
    expect(fastPath).toBe(true)
    expect(scopedCalls.length).toBe(1)
    expect(scopedCalls[0][0]).toBe('sp_user')
    expect(scopedCalls[0][1].params?.cutoff).toBe(12)
    expect(scopedCalls[0][1].curveName).toBe('VSH_FAST')
    expect(scopedCalls[0][1].scope.resolved.length).toBe(1)
    expect(scopedCalls[0][1].scope.resolved[0].curve_id).toBe('sp1')
    expect(state.getNode(workflowId, nodeId)?.outputs.summary).toEqual({ ok: true })
  })
})

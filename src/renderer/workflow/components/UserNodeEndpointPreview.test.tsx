// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { clearUserNodeCache, rememberUserNode } from '../../features/user-nodes/userNodeRegistryCache'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { UserNodeWorkflowProperties } from './UserNodeWorkflowProperties'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('UserNodeEndpointPreview', () => {
  it('renders endpoint labels and applies row overrides for endpoint-style user nodes', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null }); clearUserNodeCache()
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => undefined })
    rememberUserNode({ ...userNodeFixture, id: 'vsh_user', inputs: [{ id: 'gr', label: 'GR', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['gamma_ray'], curve_names: [], dataset_types: [] } }], methods: [{ id: 'linear', label: 'Linear', params: [] }, { id: 'clavier', label: 'Clavier', params: [] }], params: [{ id: 'gr_min_source', label: 'GR MIN (CLEAN)', type: 'select', default: 'p5', options: ['p5', 'min_value', 'mean', 'median', 'default_10', 'global_p5', 'manual'] }, { id: 'gr_max_source', label: 'GR MAX (SHALE)', type: 'select', default: 'p95', options: ['p95', 'max_value', 'mean', 'median', 'default_150', 'global_p95', 'manual'] }, { id: 'gr_min_manual', label: 'GR MIN', type: 'number', default: 10, options: [] }, { id: 'gr_max_manual', label: 'GR MAX', type: 'number', default: 150, options: [] }] })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:vsh_user', { x: 0, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['GR'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'gamma_ray', source: 'user_node_hint' as const }
    state.updateNodeConfig(workflowId, scopeId, { selection, requirement })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { contract_version: '1.0', node: 'scope', emitted_at: '2026-05-06T00:00:00.000Z', requirement, selection, resolved: [{ well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'c1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], zones: [] }], readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' } })
    const fetchMock = globalThis.fetch
    Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
    globalThis.fetch = (async () => new Response(JSON.stringify({ depth: [1000, 1001, 1002], value: [10, 20, 100] }), { status: 200 })) as typeof fetch
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:vsh_user" config={{}} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={useProjectStore.getState().wells} onChangeOutput={() => {}} />)
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(host.textContent).toContain('Global P5')
    expect(host.textContent).toContain('Apply filtered')
    expect(host.textContent).toContain('10.0')
    const minCell = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('10.0'))
    act(() => { minCell?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 24, clientY: 24 })) })
    expect(Array.from(document.body.querySelectorAll('button')).some((item) => item.textContent === 'Propagate zone')).toBe(true)
    act(() => Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Apply filtered')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    const params = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)?.config.params as Record<string, Record<string, Record<string, string>>>
    expect(params.endpoint_overrides['w1:full']).toEqual({ method: 'linear', gr_min_source: 'p5', gr_max_source: 'p95' })
    globalThis.fetch = fetchMock
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})

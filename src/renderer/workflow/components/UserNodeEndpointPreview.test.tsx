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
  const nodeConfig = (workflowId: string, nodeId: string) =>
    useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)?.config ?? {}

  it('renders declared endpoint params and applies row overrides for user nodes', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null }); clearUserNodeCache()
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => undefined })
    rememberUserNode({ ...userNodeFixture, id: 'sp_user', inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }, { id: 'rt', label: 'RT', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['deep_resistivity'], curve_names: [], dataset_types: [] } }], methods: [{ id: 'linear', label: 'Linear', params: [] }, { id: 'norm', label: 'Normalized', params: [] }], params: [{ id: 'sp_clean_zone', label: 'SP CLEAN ZONE', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' }, { id: 'sp_shale_zone', label: 'SP SHALE ZONE', type: 'number', default: 0, options: [], scope: 'input:sp', endpoint: 'max' }] })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:sp_user', { x: 0, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['RT', 'SP'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'sp', source: 'user_node_hint' as const }
    const requirements = [requirement, { axis: 'measurement' as const, value: 'deep_resistivity', source: 'user_node_hint' as const }]
    state.updateNodeConfig(workflowId, scopeId, { selection, requirement, requirements })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { contract_version: '1.1', node: 'scope', emitted_at: '2026-05-06T00:00:00.000Z', requirement, requirements, selection, resolved: [{ well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', dataset_type: 'logs', curve_id: 'c2', curve_name: 'RT', measurement: 'deep_resistivity', point_count: 3, depth_range_md: [1000, 1002], requirement: requirements[1], requirement_index: 1, zones: [] }, { well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', dataset_type: 'logs', curve_id: 'c1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1000, 1002], requirement: requirements[0], requirement_index: 0, zones: [] }], readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' } })
    const fetchMock = globalThis.fetch
    Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
    globalThis.fetch = (async () => new Response(JSON.stringify({ depth: [1000, 1001, 1002], value: [10, 20, 100] }), { status: 200 })) as typeof fetch
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:sp_user" config={{ ...nodeConfig(workflowId, nodeId), params: { sp_clean_zone_source: 'p5', sp_shale_zone_source: 'p95' } }} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={useProjectStore.getState().wells} onChangeOutput={() => {}} />)
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(host.textContent).toContain('SP CLEAN ZONE')
    expect(host.textContent).toContain('Global P95')
    expect(host.textContent).toContain('Apply filtered')
    expect(host.textContent).toContain('10.0')
    expect(host.textContent).toContain('100.0')
    expect(Array.from(host.querySelectorAll('select')).some((item) => Array.from(item.options).some((option) => option.textContent === 'Global P95'))).toBe(true)
    const minCell = Array.from(host.querySelectorAll('button')).find((item) => /^-?\d+(\.\d+)?$/.test(item.textContent ?? ''))
    act(() => { minCell?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 24, clientY: 24 })) })
    expect(Array.from(document.body.querySelectorAll('button')).some((item) => item.textContent === 'Propagate zone')).toBe(true)
    act(() => Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Apply filtered')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    const params = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)?.config.params as Record<string, Record<string, Record<string, string>>>
    expect(params.endpoint_overrides['w1:full']).toEqual({ method: 'linear', sp_clean_zone_source: 'p5', sp_shale_zone_source: 'p95' })
    globalThis.fetch = fetchMock
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('persists endpoint source changes and manual values for SP controls', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null }); clearUserNodeCache()
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => undefined })
    rememberUserNode({ ...userNodeFixture, id: 'sp_user', inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }], methods: [{ id: 'linear', label: 'Linear', params: [] }], params: [{ id: 'sp_clean_zone', label: 'SP clean zone', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' }, { id: 'sp_shale_zone', label: 'SP shale zone', type: 'number', default: -8.1, options: [], scope: 'input:sp', endpoint: 'max' }] })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:sp_user', { x: 0, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['SP'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'sp', source: 'user_node_hint' as const }
    state.updateNodeConfig(workflowId, scopeId, { selection, requirement })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { contract_version: '1.0', node: 'scope', emitted_at: '2026-05-06T00:00:00.000Z', requirement, selection, resolved: [{ well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'c1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1000, 1002], zones: [] }], readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' } })
    const fetchMock = globalThis.fetch
    Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
    globalThis.fetch = (async () => new Response(JSON.stringify({ depth: [1000, 1001, 1002], value: [-50, -20, 0] }), { status: 200 })) as typeof fetch
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:sp_user" config={{ ...nodeConfig(workflowId, nodeId), params: { sp_clean_zone_source: 'p5', sp_shale_zone_source: 'p95' } }} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={useProjectStore.getState().wells} onChangeOutput={() => {}} />)
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    })
    const selects = Array.from(host.querySelectorAll('select')).filter((item) => Array.from(item.options).some((option) => option.textContent === 'Manual'))
    const [cleanSelect, shaleSelect] = selects as [HTMLSelectElement, HTMLSelectElement]
    act(() => { cleanSelect.value = 'min_value'; cleanSelect.dispatchEvent(new Event('change', { bubbles: true })) })
    let params = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)?.config.params as Record<string, unknown>
    expect(params.sp_clean_zone_source).toBe('min_value')
    expect(params.sp_clean_zone).toBe(-50)
    await act(async () => {
      shaleSelect.value = 'manual'
      shaleSelect.dispatchEvent(new Event('change', { bubbles: true }))
      await Promise.resolve()
      await Promise.resolve()
    })
    params = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)?.config.params as Record<string, unknown>
    expect(params.sp_shale_zone_source).toBe('manual')
    expect(params.sp_shale_zone).toBe(-8.1)
    expect(Boolean(host.querySelector('input[type="number"]'))).toBe(false)
    globalThis.fetch = fetchMock
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('humanizes fallback method labels for generic user-node rows', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null }); clearUserNodeCache()
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => undefined })
    rememberUserNode({ ...userNodeFixture, id: 'sp_user', inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }], methods: [], params: [{ id: 'sp_clean_zone', label: 'SP clean zone', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' }, { id: 'sp_shale_zone', label: 'SP shale zone', type: 'number', default: -18.8, options: [], scope: 'input:sp', endpoint: 'max' }] })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:sp_user', { x: 0, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['SP'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'sp', source: 'user_node_hint' as const }
    state.updateNodeConfig(workflowId, scopeId, { selection, requirement })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { contract_version: '1.0', node: 'scope', emitted_at: '2026-05-06T00:00:00.000Z', requirement, selection, resolved: [{ well_id: 'w1', well_name: 'CRAIGs', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'c1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1000, 1002], zones: [] }], readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' } })
    const fetchMock = globalThis.fetch
    Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
    globalThis.fetch = (async () => new Response(JSON.stringify({ depth: [1000, 1001, 1002], value: [-56.8, -40, -18.8] }), { status: 200 })) as typeof fetch
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:sp_user" config={nodeConfig(workflowId, nodeId)} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={useProjectStore.getState().wells} onChangeOutput={() => {}} />)
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    })
    expect(Array.from(host.querySelectorAll('button')).some((item) => item.textContent === 'Linear')).toBe(true)
    globalThis.fetch = fetchMock
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('does not fall back to gamma rows when the scope contract has no SP matches', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null }); clearUserNodeCache()
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => undefined })
    rememberUserNode({ ...userNodeFixture, id: 'sp_user', inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }], methods: [{ id: 'linear', label: 'Linear', params: [] }], params: [{ id: 'sp_clean_zone', label: 'SP clean zone', type: 'number', default: -50, options: [], scope: 'input:sp', endpoint: 'min' }, { id: 'sp_shale_zone', label: 'SP shale zone', type: 'number', default: -18.8, options: [], scope: 'input:sp', endpoint: 'max' }] })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:sp_user', { x: 0, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['GR'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'gamma_ray', source: 'vshale_hint' as const }
    state.updateNodeConfig(workflowId, scopeId, { selection, requirement })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { contract_version: '1.0', node: 'scope', emitted_at: '2026-05-06T00:00:00.000Z', requirement, selection, resolved: [{ well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'c1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], zones: [] }], readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' } })
    const fetchMock = globalThis.fetch
    Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
    globalThis.fetch = (async () => new Response(JSON.stringify({ depth: [], value: [] }), { status: 200 })) as typeof fetch
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:sp_user" config={nodeConfig(workflowId, nodeId)} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={useProjectStore.getState().wells} onChangeOutput={() => {}} />)
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    })
    expect(host.textContent).toContain('0 of 0 rows shown')
    expect(host.textContent?.includes('L05-06')).toBe(false)
    globalThis.fetch = fetchMock
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})

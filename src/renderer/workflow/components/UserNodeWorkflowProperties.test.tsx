// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import { clearUserNodeCache, rememberUserNode } from '../../features/user-nodes/userNodeRegistryCache'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { useWorkflowStore } from '../../stores/workflowStore'
import { UserNodeWorkflowProperties } from './UserNodeWorkflowProperties'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const runCalls: Array<[string, string | undefined]> = []
const apiState = { nodes: [] as UserNodeRecord[] }

vi.mock('../runWorkflow', () => ({
  runWorkflow: async (workflowId: string, nodeId?: string) => { runCalls.push([workflowId, nodeId]) },
}))

vi.mock('../../features/user-nodes/api', () => ({
  listUserNodes: async () => apiState.nodes,
  warmUserNode: async () => undefined,
}))

describe('UserNodeWorkflowProperties', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    apiState.nodes = []
    runCalls.length = 0
    vi.useRealTimers()
  })

  it('renders method models and grouped config from the user-node contract', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    clearUserNodeCache()
    rememberUserNode({
      ...userNodeFixture,
      id: 'sp_vsh',
      name: 'VShale from SP',
      inputs: [
        { id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } },
        { id: 'rt', label: 'RT', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['deep_resistivity'], curve_names: [], dataset_types: [] } },
      ],
      outputs: [{ id: 'vsh', label: 'VSH_SP', type: 'Curve', unit: 'v/v' }],
      methods: [{ id: 'linear', label: 'Linear', params: ['sp_clean_zone', 'sp_shale_zone'] }, { id: 'norm', label: 'Normalized', params: [] }],
      params: [
        { id: 'sp_clean_zone', label: 'SP clean zone', type: 'number', default: -30, options: [], scope: 'input:sp', method: 'linear' },
        { id: 'sp_shale_zone', label: 'SP shale zone', type: 'number', default: 0, options: [], scope: 'input:sp', method: 'linear' },
      ],
    })
    apiState.nodes = [{
      ...userNodeFixture,
      id: 'sp_vsh',
      name: 'VShale from SP',
      inputs: [
        { id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } },
        { id: 'rt', label: 'RT', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['deep_resistivity'], curve_names: [], dataset_types: [] } },
      ],
      outputs: [{ id: 'vsh', label: 'VSH_SP', type: 'Curve', unit: 'v/v' }],
      methods: [{ id: 'linear', label: 'Linear', params: ['sp_clean_zone', 'sp_shale_zone'] }, { id: 'norm', label: 'Normalized', params: [] }],
      params: [
        { id: 'sp_clean_zone', label: 'SP clean zone', type: 'number', default: -30, options: [], scope: 'input:sp', method: 'linear' },
        { id: 'sp_shale_zone', label: 'SP shale zone', type: 'number', default: 0, options: [], scope: 'input:sp', method: 'linear' },
      ],
    }]
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:sp_vsh', { x: 0, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['SP'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'sp', source: 'user_node_hint' as const }
    state.updateNodeConfig(workflowId, scopeId, { selection, requirement })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { contract_version: '1.0', node: 'scope', emitted_at: '2026-05-06T00:00:00.000Z', requirement, selection, resolved: [{ well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'c1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1000, 1002], zones: [] }], readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' } })
    const fetchMock = globalThis.fetch
    Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
    globalThis.fetch = (async () => new Response(JSON.stringify({ depth: [1000, 1001, 1002], value: [-50, -20, 0] }), { status: 200 })) as typeof fetch
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:sp_vsh" config={{}} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={[]} onChangeOutput={() => {}} />)
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    })
    expect(host.textContent).toContain('Models')
    expect(host.textContent).toContain('VSHALE')
    expect(host.textContent?.includes('VShale from SP')).toBe(false)
    expect(host.textContent).toContain('SP clean zone')
    expect(host.textContent).toContain('L05-06')
    expect(host.textContent).toContain('Method')
    expect(Boolean(host.querySelector('input[placeholder="Search wells or zones"]'))).toBe(true)
    expect(Array.from(host.querySelectorAll('input[type="number"]')).some((item) => (item as HTMLInputElement).value === '-30')).toBe(false)
    act(() => Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent?.includes('SP clean')).toBe(false)
    expect((host.querySelector('input[placeholder="Vsh_GR"]') as HTMLInputElement | null)?.value).toBe('VSH_SP')
    globalThis.fetch = fetchMock
    act(() => root.unmount())
  })

  it('does not crash on legacy cached records without methods', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    clearUserNodeCache()
    const legacy = { ...userNodeFixture, id: 'legacy', methods: undefined } as unknown as UserNodeRecord
    rememberUserNode(legacy)
    apiState.nodes = [legacy]
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'user_node:legacy', { x: 0, y: 0 })
    const host = document.createElement('div')
    const root = createRoot(host)
    act(() => root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:legacy" config={{}} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={[]} onChangeOutput={() => {}} />))
    expect(host.textContent).toContain('Models')
    expect(host.textContent).toContain('Config')
    expect(host.textContent?.includes('No method declared')).toBe(false)
    expect(host.textContent).toContain('Shared parameters')
    act(() => Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent?.includes('Shared parameters')).toBe(false)
    act(() => root.unmount())
  })

  it('autoruns after parameter changes when enabled', async () => {
    vi.useFakeTimers()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    clearUserNodeCache()
    rememberUserNode(userNodeFixture)
    apiState.nodes = [userNodeFixture]
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'user_node:vsh', { x: 0, y: 0 })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:vsh" config={{ autoRun: true }} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={[]} onChangeOutput={() => {}} />)
      await Promise.resolve()
    })
    const input = host.querySelector('input[type="number"]') as HTMLInputElement | null
    expect(input?.value).toBe('10')
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(input, '12')
      input!.dispatchEvent(new Event('input', { bubbles: true }))
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })
    expect(JSON.stringify(runCalls)).toContain(JSON.stringify([workflowId, nodeId]))
    act(() => root.unmount())
  })

  it('runs select changes immediately when autorun is enabled', async () => {
    vi.useFakeTimers()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    clearUserNodeCache()
    rememberUserNode({
      ...userNodeFixture,
      id: 'select_vsh',
      params: [{ id: 'model', label: 'Model', type: 'select', default: 'linear', options: ['linear', 'larionov'] }],
    })
    apiState.nodes = [{
      ...userNodeFixture,
      id: 'select_vsh',
      params: [{ id: 'model', label: 'Model', type: 'select', default: 'linear', options: ['linear', 'larionov'] }],
    }]
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'user_node:select_vsh', { x: 0, y: 0 })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:select_vsh" config={{ autoRun: true }} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={[]} onChangeOutput={() => {}} />)
      await Promise.resolve()
    })
    const select = host.querySelector('select') as HTMLSelectElement | null
    await act(async () => {
      if (!select) return
      Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set?.call(select, 'larionov')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      vi.advanceTimersByTime(1)
      await Promise.resolve()
    })
    expect(JSON.stringify(runCalls)).toContain(JSON.stringify([workflowId, nodeId]))
    act(() => root.unmount())
  })

  it('keeps parameter changes manual when autorun is disabled', async () => {
    vi.useFakeTimers()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    clearUserNodeCache()
    rememberUserNode(userNodeFixture)
    apiState.nodes = [userNodeFixture]
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'user_node:vsh', { x: 0, y: 0 })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:vsh" config={{}} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={[]} onChangeOutput={() => {}} />)
      await Promise.resolve()
    })
    const input = host.querySelector('input[type="number"]') as HTMLInputElement | null
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(input, '14')
      input!.dispatchEvent(new Event('input', { bubbles: true }))
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })
    expect(runCalls.length).toBe(0)
    act(() => root.unmount())
  })

  it('refreshes stale cached contracts and removes undeclared params from config', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    clearUserNodeCache()
    rememberUserNode({
      ...userNodeFixture,
      id: 'vsh',
      params: [
        { id: 'nphi_matrix', label: 'NPHI Matrix', type: 'number', default: 0, options: [] },
        { id: 'rhob_matrix', label: 'RHOB Matrix', type: 'number', default: 2.65, options: [] },
      ],
    })
    apiState.nodes = [userNodeFixture]
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'user_node:vsh', { x: 0, y: 0 }, {
      params: { gr_min: 10, nphi_matrix: 0, rhob_matrix: 2.65 },
    })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:vsh" config={useWorkflowStore.getState().getNode(workflowId, nodeId)?.config ?? {}} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={[]} onChangeOutput={() => {}} />)
      await Promise.resolve(); await Promise.resolve()
    })
    expect(host.textContent?.includes('NPHI Matrix')).toBe(false)
    expect(host.textContent).toContain('GR Min')
    expect(useWorkflowStore.getState().getNode(workflowId, nodeId)?.config.params).toEqual({ gr_min: 10 })
    act(() => root.unmount())
  })
})

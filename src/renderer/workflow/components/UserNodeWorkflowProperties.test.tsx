// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import { clearUserNodeCache, rememberUserNode } from '../../features/user-nodes/userNodeRegistryCache'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { useWorkflowStore } from '../../stores/workflowStore'
import { UserNodeWorkflowProperties } from './UserNodeWorkflowProperties'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('UserNodeWorkflowProperties', () => {
  it('renders method models and grouped config from the user-node contract', () => {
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
      methods: [{ id: 'linear', label: 'Linear', params: ['sp_clean'] }, { id: 'norm', label: 'Normalized', params: [] }],
      params: [
        { id: 'sp_clean', label: 'SP clean', type: 'number', default: -30, options: [], scope: 'input:sp', method: 'linear' },
        { id: 'rt_cutoff', label: 'RT cutoff', type: 'number', default: 20, options: [], scope: 'input:rt' },
      ],
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeId = state.addNode(workflowId, 'user_node:sp_vsh', { x: 0, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: nodeId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: { resolved: [{ well_id: 'w1', well_name: 'L05-06', dataset_name: 'Main', curve_name: 'SP', zones: [] }] } })
    const host = document.createElement('div')
    const root = createRoot(host)
    act(() => root.render(<UserNodeWorkflowProperties workflowId={workflowId} nodeId={nodeId} type="user_node:sp_vsh" config={{}} outputConfig={{ target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }} wells={[]} onChangeOutput={() => {}} />))
    expect(host.textContent).toContain('Models')
    expect(host.textContent).toContain('SP clean')
    expect(host.textContent).toContain('L05-06')
    expect(host.textContent).toContain('Method')
    expect(host.textContent).toContain('-30')
    expect(host.textContent).toContain('RT cutoff')
    expect(Boolean(host.querySelector('input[placeholder="Search wells or zones"]'))).toBe(true)
    act(() => Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent?.includes('RT cutoff')).toBe(false)
    expect(host.textContent?.includes('SP clean')).toBe(false)
    expect((host.querySelector('input[placeholder="Vsh_GR"]') as HTMLInputElement | null)?.value).toBe('VSH_SP')
    act(() => root.unmount())
  })

  it('does not crash on legacy cached records without methods', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    clearUserNodeCache()
    const legacy = { ...userNodeFixture, id: 'legacy', methods: undefined } as unknown as UserNodeRecord
    rememberUserNode(legacy)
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
})

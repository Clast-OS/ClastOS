// @vitest-environment jsdom
import './userNodeWorkflowPropertiesTestSupport'
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { createScopedNode, resetUserNodeWorkflowState, setScopeOutput } from './userNodeWorkflowPropertiesWorkflow'
import { mockCurveFetch, renderUserNodeProperties } from './userNodeWorkflowPropertiesRender'
import { resetUserNodeWorkflowPropertiesTestState, seedUserNode } from './userNodeWorkflowPropertiesTestSupport'

describe('UserNodeWorkflowProperties preview table', () => {
  afterEach(() => {
    resetUserNodeWorkflowState()
    resetUserNodeWorkflowPropertiesTestState()
  })

  it('renders user-node parameters in the preview table', async () => {
    const node = { ...userNodeFixture, id: 'sp_vsh', name: 'VShale from SP', inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }, { id: 'rt', label: 'RT', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['deep_resistivity'], curve_names: [], dataset_types: [] } }], outputs: [{ id: 'vsh', label: 'VSH_SP', type: 'Curve', unit: 'v/v' }], methods: [{ id: 'linear', label: 'Linear', params: ['sp_clean_zone', 'sp_shale_zone'] }, { id: 'norm', label: 'Normalized', params: [] }], params: [{ id: 'sp_clean_zone', label: 'SP clean zone', type: 'number', default: -30, options: [], scope: 'input:sp', method: 'linear', endpoint: 'min' }, { id: 'sp_shale_zone', label: 'SP shale zone', type: 'number', default: 0, options: [], scope: 'input:sp', method: 'linear', endpoint: 'max' }] } as UserNodeRecord
    seedUserNode(node)
    const { state, workflowId, scopeId, nodeId } = createScopedNode('user_node:sp_vsh')
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['SP'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'sp', source: 'user_node_hint' as const }
    setScopeOutput(state, workflowId, scopeId, selection, requirement, [{ well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'c1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1000, 1002], zones: [] }])
    const restoreFetch = mockCurveFetch({ depth: [1000, 1001, 1002], value: [-50, -20, 0] })
    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:sp_vsh', flushCount: 3 })
    expect(host.textContent).toContain('Models')
    expect(host.textContent).toContain('VSHALE')
    expect(host.textContent).toContain('SP clean zone')
    expect(host.textContent).toContain('L05-06')
    expect(Boolean(host.querySelector('input[placeholder="Search wells or zones"]'))).toBe(true)
    act(() => Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect((host.querySelector('input[placeholder="Vsh_GR"]') as HTMLInputElement | null)?.value).toBe('VSH_SP')
    restoreFetch()
    unmount()
  })
})

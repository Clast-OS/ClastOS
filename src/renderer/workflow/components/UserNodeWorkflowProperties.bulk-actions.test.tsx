// @vitest-environment jsdom
import './userNodeWorkflowPropertiesTestSupport'
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { useWorkflowStore } from '../../stores/workflowStore'
import { createScopedNode, resetUserNodeWorkflowState, setScopeOutput } from './userNodeWorkflowPropertiesWorkflow'
import { mockCurveFetch, renderUserNodeProperties } from './userNodeWorkflowPropertiesRender'
import { resetUserNodeWorkflowPropertiesTestState, seedUserNode } from './userNodeWorkflowPropertiesTestSupport'

describe('UserNodeWorkflowProperties bulk actions', () => {
  afterEach(() => {
    resetUserNodeWorkflowState()
    resetUserNodeWorkflowPropertiesTestState()
  })

  it('restores bulk actions and row overrides for generic numeric model params', async () => {
    const node = { ...userNodeFixture, id: 'matrix_user', inputs: [{ id: 'nphi', label: 'NPHI', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['neutron_porosity'], curve_names: [], dataset_types: [] } }], params: [{ id: 'nphi_matrix', label: 'NPHI Matrix', type: 'number', default: 0, options: [], scope: 'input:nphi' }, { id: 'rhob_matrix', label: 'RHOB Matrix', type: 'number', default: 2.65, options: [], scope: 'input:nphi' }] } as UserNodeRecord
    seedUserNode(node)
    const { state, workflowId, scopeId, nodeId } = createScopedNode('user_node:matrix_user')
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['NPHI'], interval: { mode: 'full_dataset' as const, zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement' as const, value: 'neutron_porosity', source: 'user_node_hint' as const }
    setScopeOutput(state, workflowId, scopeId, selection, requirement, [{ well_id: 'w1', well_name: 'L05-06', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'c1', curve_name: 'NPHI', measurement: 'neutron_porosity', point_count: 3, depth_range_md: [1000, 1002], zones: [] }])
    const restoreFetch = mockCurveFetch({ depth: [1000, 1001, 1002], value: [0, 0.2, 0.35] })
    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:matrix_user', flushCount: 3 })
    expect(host.textContent).toContain('Apply filtered')
    expect(host.textContent).toContain('Undo')
    const valueCell = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === '0.00')
    act(() => valueCell?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 20, clientY: 20 })))
    act(() => Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Apply filtered')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    const params = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)?.config.params as { endpoint_overrides: Record<string, Record<string, string>> }
    expect(params.endpoint_overrides['w1:full']?.nphi_matrix_source).toBe('min_value')
    expect(params.endpoint_overrides['w1:full']?.rhob_matrix_source).toBe('min_value')
    restoreFetch()
    unmount()
  })
})

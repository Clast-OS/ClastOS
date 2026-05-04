// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import WorkflowProperties from './WorkflowProperties'
import { usePropertiesStore } from '../../stores/propertiesStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { ScopeOraclePanel } from '../../workflow/components/ScopeOraclePanel'
import {
  clearScopeOracleUniverseCache,
  writeScopeOracleUniverse,
} from '../../workflow/components/useScopeOracleEffects'

;(vi as unknown as { mock: (path: string, factory: () => unknown) => void }).mock('../../lib/fetchBackend', () => ({
  fetchBackend: vi.fn(() => new Promise(() => {})),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('WorkflowProperties', () => {
  it('rerenders when the selected workflow node config changes', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    usePropertiesStore.setState({ context: null })
    useProjectStore.setState({ wells: [] })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId, nodeId })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<WorkflowProperties />))
    const selects = () => Array.from(host.querySelectorAll('select')) as HTMLSelectElement[]
    expect(selects()[1]?.value).toBe('p5')
    act(() => {
      useWorkflowStore.getState().updateNodeConfig(workflowId, nodeId, {
        ...useWorkflowStore.getState().getNode(workflowId, nodeId)?.config,
        gr_min_source: 'mean',
      })
    })
    expect(selects()[1]?.value).toBe('mean')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows a save tab for vshale output configuration', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    usePropertiesStore.setState({ context: null })
    useProjectStore.setState({
      wells: [{ well_id: 'well_1', well_name: 'Well 1', datasets: [{ id: 'dataset_1', name: 'FINAL', dataset_type: 'log', curves: [] }] }],
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId, nodeId })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<WorkflowProperties />))
    expect(host.textContent).toContain('Models')
    expect(host.textContent).toContain('Config')
    const saveButton = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')
    act(() => saveButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent).toContain('Curve name')
    expect(host.textContent).toContain('Existing dataset')
    expect((host.querySelector('input[placeholder="Vsh_GR"]') as HTMLInputElement | null)?.value).toBe('Vsh_GR')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows the default Vsh_GR name even for legacy vshale nodes without curveName', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    usePropertiesStore.setState({ context: null })
    useProjectStore.setState({
      wells: [{ well_id: 'well_1', well_name: 'Well 1', datasets: [{ id: 'dataset_1', name: 'FINAL', dataset_type: 'log', curves: [] }] }],
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const node = useWorkflowStore.getState().getNode(workflowId, nodeId)
    useWorkflowStore.getState().updateNodeConfig(workflowId, nodeId, {
      ...(node?.config ?? {}),
      curveName: undefined,
      writeEnabled: undefined,
    })
    usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId, nodeId })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<WorkflowProperties />))
    const saveButton = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')
    act(() => saveButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect((host.querySelector('input[placeholder="Vsh_GR"]') as HTMLInputElement | null)?.value).toBe('Vsh_GR')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('keeps the scope oracle ready state stable while a cached universe refreshes in the background', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    usePropertiesStore.setState({ context: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    clearScopeOracleUniverseCache()
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' }, {
      requirement: { axis: 'measurement', value: 'gamma_ray' },
      fetched_at: '2026-04-25T00:00:00.000Z',
      wells: [{ well_id: 'well-1', well_name: 'Well 1', field: 'Field', operator: 'Operator', satisfies_requirement: true, matching_curve_count: 1 }],
      dataset_groups: [{ dataset_name: 'Raw LAS', dataset_type: 'las', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'dataset-1', well_id: 'well-1' }] }],
      curve_groups: [{ curve_name: 'GR', measurement: 'gamma_ray', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'curve-1', well_id: 'well-1', dataset_id: 'dataset-1', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }] }],
      zones: [],
      stats: {
        total_wells: 1,
        matching_wells: 1,
        total_dataset_groups: 1,
        matching_dataset_groups: 1,
        total_curve_groups: 1,
        matching_curve_groups: 1,
        total_zones: 0,
        zones_with_overlap: 0,
      },
    })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = useWorkflowStore.getState().addNode(
      workflowId,
      'vshale',
      { x: 120, y: 0 },
      { nodeLabel: 'Vshale' },
    )
    useWorkflowStore.getState().addEdge(workflowId, {
      sourceNodeId: scopeId,
      sourcePortId: 'scope',
      targetNodeId: vshaleId,
      targetPortId: 'scope',
    })
    act(() => root.render(
      <ScopeOraclePanel
        workflowId={workflowId}
        nodeId={scopeId}
        config={{
          requirement: { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
          selection: {
            well_ids: ['well-1'],
            dataset_name_filter: ['Raw LAS'],
            curve_name_filter: ['GR'],
            interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
          },
        }}
      />
    ))
    expect(host.textContent).toContain('Ready for Vshale')
    expect(host.textContent?.includes('Blocked')).toBe(false)
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
  })
})

// @vitest-environment jsdom
import { act } from 'react'
import { fireEvent, waitFor } from '@testing-library/react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { listUserNodes } from '../../../user-nodes/api'
import { getIntentVocabulary } from '../../../inventory-intent/api'
import { clearUserNodeCache, rememberUserNode } from '../../../user-nodes/userNodeRegistryCache'
import { userNodeFixture } from '../../../user-nodes/userNodeTestFixture'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import type { OracleUniverse } from '../contracts/scopeV1'
import { ScopeOraclePanel } from './ScopeOraclePanel'
import { clearScopeAutoSeedCache, clearScopeOracleUniverseCache, writeScopeOracleUniverse } from './useScopeOracleEffects'

vi.mock('../../../../lib/fetchBackend', () => ({ fetchBackend: vi.fn(() => new Promise(() => {})) }))
vi.mock('../../../user-nodes/api', () => ({ listUserNodes: vi.fn(async () => []) }))
vi.mock('../../../inventory-intent/api', () => ({ getIntentVocabulary: vi.fn(async () => { throw new Error('no vocabulary') }) }))

const listUserNodesMock = listUserNodes as unknown as {
  mockImplementation: (impl: () => Promise<unknown>) => void
  mockResolvedValue: (value: unknown) => void
}

const vocabularyMock = getIntentVocabulary as unknown as {
  mockResolvedValue: (value: unknown) => void
  mockRejectedValue: (reason: unknown) => void
}

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('ScopeOraclePanel', () => {
  const universe: OracleUniverse = {
    requirement: { axis: 'measurement', value: 'gamma_ray' },
    fetched_at: '2026-05-09T00:00:00.000Z',
    wells: ['A', 'B', 'C', 'D'].map((name, index) => ({ well_id: `well-${index}`, well_name: name, field: 'Field', operator: 'Operator', satisfies_requirement: true, matching_curve_count: 1 })),
    dataset_groups: [
      { dataset_name: 'Raw LAS', dataset_type: 'las', well_count: 2, satisfies_requirement: true, instances: [{ dataset_id: 'dataset-0', well_id: 'well-0' }, { dataset_id: 'dataset-1', well_id: 'well-1' }] },
      { dataset_name: 'Processed', dataset_type: 'las', well_count: 2, satisfies_requirement: true, instances: [{ dataset_id: 'dataset-2', well_id: 'well-2' }, { dataset_id: 'dataset-3', well_id: 'well-3' }] },
    ],
    curve_groups: [
      { curve_name: 'GR', measurement: 'gamma_ray', instance_count: 2, well_count: 2, satisfies_requirement: true, instances: [{ curve_id: 'curve-0', well_id: 'well-0', dataset_id: 'dataset-0', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }, { curve_id: 'curve-1', well_id: 'well-1', dataset_id: 'dataset-1', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }] },
      { curve_name: 'CGR', measurement: 'gamma_ray', instance_count: 2, well_count: 2, satisfies_requirement: true, instances: [{ curve_id: 'curve-2', well_id: 'well-2', dataset_id: 'dataset-2', dataset_name: 'Processed', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }, { curve_id: 'curve-3', well_id: 'well-3', dataset_id: 'dataset-3', dataset_name: 'Processed', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }] },
    ],
    zones: [],
    stats: { total_wells: 4, matching_wells: 4, total_dataset_groups: 2, matching_dataset_groups: 2, total_curve_groups: 2, matching_curve_groups: 2, total_zones: 0, zones_with_overlap: 0 },
  }
  const spUniverse: OracleUniverse = {
    requirement: { axis: 'measurement', value: 'sp' },
    fetched_at: '2026-05-09T00:00:00.000Z',
    wells: [{ well_id: 'well-0', well_name: 'A', field: 'Field', operator: 'Operator', satisfies_requirement: true, matching_curve_count: 1 }],
    dataset_groups: [{ dataset_name: 'Raw LAS', dataset_type: 'las', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'dataset-0', well_id: 'well-0' }] }],
    curve_groups: [{ curve_name: 'SP', measurement: 'sp', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'curve-sp', well_id: 'well-0', dataset_id: 'dataset-0', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }] }],
    zones: [],
    stats: { total_wells: 1, matching_wells: 1, total_dataset_groups: 1, matching_dataset_groups: 1, total_curve_groups: 1, matching_curve_groups: 1, total_zones: 0, zones_with_overlap: 0 },
  }
  const rtUniverse: OracleUniverse = {
    requirement: { axis: 'measurement', value: 'deep_resistivity' },
    fetched_at: '2026-05-09T00:00:00.000Z',
    wells: [{ well_id: 'well-0', well_name: 'A', field: 'Field', operator: 'Operator', satisfies_requirement: true, matching_curve_count: 1 }],
    dataset_groups: [{ dataset_name: 'Raw LAS', dataset_type: 'las', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'dataset-0', well_id: 'well-0' }] }],
    curve_groups: [{ curve_name: 'RT', measurement: 'deep_resistivity', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'curve-rt', well_id: 'well-0', dataset_id: 'dataset-0', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }] }],
    zones: [],
    stats: { total_wells: 1, matching_wells: 1, total_dataset_groups: 1, matching_dataset_groups: 1, total_curve_groups: 1, matching_curve_groups: 1, total_zones: 0, zones_with_overlap: 0 },
  }
  const nphiUniverse: OracleUniverse = {
    requirement: { axis: 'measurement', value: 'neutron_porosity' },
    fetched_at: '2026-05-09T00:00:00.000Z',
    wells: [{ well_id: 'well-0', well_name: 'A', field: 'Field', operator: 'Operator', satisfies_requirement: true, matching_curve_count: 1 }],
    dataset_groups: [{ dataset_name: 'Raw LAS', dataset_type: 'las', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'dataset-0', well_id: 'well-0' }] }],
    curve_groups: [{ curve_name: 'NPHI', measurement: 'neutron_porosity', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'curve-nphi', well_id: 'well-0', dataset_id: 'dataset-0', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }] }],
    zones: [],
    stats: { total_wells: 1, matching_wells: 1, total_dataset_groups: 1, matching_dataset_groups: 1, total_curve_groups: 1, matching_curve_groups: 1, total_zones: 0, zones_with_overlap: 0 },
  }

  it('reseeds stale filters when the inferred requirement changes', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' }, universe)
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = useWorkflowStore.getState().addNode(workflowId, 'vshale', { x: 120, y: 0 })
    useWorkflowStore.getState().addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={{ selection: { well_ids: ['well-0', 'well-1'], dataset_name_filter: ['Raw LAS'], curve_name_filter: ['GR'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } } }} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(host.textContent).toContain('A')
    expect(host.textContent).toContain('B')
    expect(host.textContent).toContain('C')
    expect(host.textContent).toContain('D')
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
  })

  it('does not loop when the seeded selection already matches the current universe', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' }, universe)
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={{
        requirement: { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
        selection: {
          well_ids: ['well-0', 'well-1', 'well-2', 'well-3'],
          dataset_name_filter: ['Raw LAS', 'Processed'],
          curve_name_filter: ['GR', 'CGR'],
          interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
        },
      }} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(host.textContent).toContain('4/4 wells match')
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
  })

  it('restores a merged cached universe immediately for multiple downstream requirements', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' }, universe)
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'sp', source: 'user_node_hint' }, spUniverse)
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={{
        requirement: { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
        requirements: [
          { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
          { axis: 'measurement', value: 'sp', source: 'user_node_hint' },
        ],
        selection: { well_ids: [], dataset_name_filter: [], curve_name_filter: [], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } },
      }} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(host.textContent).toContain('SP')
    expect(host.textContent).toContain('GR')
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
  })

  it('hydrates Pickett Plot requirements from the downstream scope edge', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'deep_resistivity', source: 'vshale_hint' }, rtUniverse)
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'neutron_porosity', source: 'vshale_hint' }, nphiUniverse)
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const pickettId = useWorkflowStore.getState().addNode(workflowId, 'plot_pickett', { x: 120, y: 0 })
    useWorkflowStore.getState().addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: pickettId, targetPortId: 'x' })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={{ selection: { well_ids: [], dataset_name_filter: [], curve_name_filter: [], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } } }} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(host.textContent).not.toContain('No requirement set.')
    expect(host.textContent).toContain('deep_resistivity')
    expect(host.textContent).toContain('RT')
    expect(host.textContent).toContain('NPHI')
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
  })

  it('keeps cached SP requirements stable while user-node registry is still loading', async () => {
    listUserNodesMock.mockImplementation(() => new Promise(() => {}))
    clearUserNodeCache()
    rememberUserNode({
      ...userNodeFixture,
      id: 'sp_vsh',
      name: 'VShale from SP',
      inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }],
    })
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' }, universe)
    writeScopeOracleUniverse('project-1', { axis: 'measurement', value: 'sp', source: 'user_node_hint' }, spUniverse)
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 }, {
      requirement: { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' },
      requirements: [
        { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' },
        { axis: 'measurement', value: 'sp', source: 'user_node_hint' },
      ],
      selection: { well_ids: ['well-0'], dataset_name_filter: ['Raw LAS'], curve_name_filter: ['GR', 'SP'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } },
    })
    const vshaleId = useWorkflowStore.getState().addNode(workflowId, 'vshale', { x: 120, y: 0 })
    const spId = useWorkflowStore.getState().addNode(workflowId, 'user_node:sp_vsh', { x: 240, y: 0 })
    useWorkflowStore.getState().addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' })
    useWorkflowStore.getState().addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: spId, targetPortId: 'scope' })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={useWorkflowStore.getState().getNode(workflowId, scopeId)?.config ?? {}} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(host.textContent).toContain('SP')
    expect(host.textContent).toContain('GR')
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    clearUserNodeCache()
    listUserNodesMock.mockResolvedValue([])
  })

  it('lets the user add a manual Scope requirement when downstream is agnostic (QC Audit)', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const qcId = useWorkflowStore.getState().addNode(workflowId, 'ml_qc_audit', { x: 120, y: 0 })
    useWorkflowStore.getState().addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: qcId, targetPortId: 'scope' })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={{ selection: { well_ids: [], dataset_name_filter: [], curve_name_filter: [], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } } }} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    // Agnostic QC contributes no priors, so the Scope starts empty but usable.
    expect(host.textContent).toContain('No requirement set.')
    const input = host.querySelector('input[aria-label="New requirement value"]')
    expect(input).not.toBeNull()
    await act(async () => {
      fireEvent.change(input!, { target: { value: 'gamma_ray' } })
    })
    const addButton = host.querySelector('button[aria-label="Add requirement"]')
    expect(addButton).not.toBeNull()
    await act(async () => {
      fireEvent.click(addButton!)
      await Promise.resolve()
      await Promise.resolve()
    })
    const scopeNode = useWorkflowStore.getState().getNode(workflowId, scopeId)
    expect(scopeNode?.config.requirements).toEqual([
      { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
    ])
    expect(host.textContent).toContain('gamma_ray')
    expect(host.textContent).not.toContain('No requirement set.')
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
  })

  it('auto-seeds Scope requirements from the archive vocabulary with no typing (QC Audit)', async () => {
    vocabularyMock.mockResolvedValue({
      archive_measurements: [
        { code: 'gamma_ray', label: 'Gamma ray', wells: 2 },
        { code: 'bulk_density', label: 'Bulk density', wells: 1 },
      ],
      curated_measurements: [],
    })
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' } })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const qcId = useWorkflowStore.getState().addNode(workflowId, 'ml_qc_audit', { x: 120, y: 0 })
    useWorkflowStore.getState().addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: qcId, targetPortId: 'scope' })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={{ selection: { well_ids: [], dataset_name_filter: [], curve_name_filter: [], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } } }} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    await waitFor(() => {
      const scopeNode = useWorkflowStore.getState().getNode(workflowId, scopeId)
      expect(scopeNode?.config.requirements).toEqual([
        { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
        { axis: 'measurement', value: 'bulk_density', source: 'manual_override' },
      ])
    })
    expect(host.textContent).toContain('gamma_ray')
    expect(host.textContent).not.toContain('No requirement set.')
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    vocabularyMock.mockRejectedValue(new Error('no vocabulary'))
  })

  it('shows the whole database unblocked when connected with zero requirements', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({
      wells: [
        {
          well_id: 'well-0',
          well_name: 'A-1',
          datasets: [
            {
              id: 'dataset-0',
              name: 'Raw LAS',
              dataset_type: 'las',
              curves: [
                { curve_id: 'curve-gr', name: 'GR', curve_type: 'log', point_count: 10, measurement: 'gamma_ray' },
                { curve_id: 'curve-rt', name: 'RT', curve_type: 'log', point_count: 8, measurement: 'deep_resistivity' },
              ],
            },
          ],
        },
      ],
      activeProject: { project_id: 'project-1', project_name: 'Project', location: '/tmp/project', coordinate_system: 'EPSG:4326', unit_system: 'm' },
    })
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow')
    useWorkflowStore.getState().setActiveWorkflow(workflowId)
    const scopeId = useWorkflowStore.getState().addNode(workflowId, 'scope', { x: 0, y: 0 })
    const qcId = useWorkflowStore.getState().addNode(workflowId, 'ml_qc_audit', { x: 120, y: 0 })
    useWorkflowStore.getState().addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: qcId, targetPortId: 'scope' })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={{ selection: { well_ids: [], dataset_name_filter: [], curve_name_filter: [], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } } }} />)
      await Promise.resolve()
      await Promise.resolve()
    })
    // Inventory is visible even with zero requirements…
    expect(host.textContent).toContain('A-1')
    expect(host.textContent).toContain('GR')
    // …never blocked for lack of requirements, and selection passes on its own…
    expect(host.textContent).not.toContain('NO_REQUIREMENTS_SET')
    await waitFor(() => {
      const scopeNode = useWorkflowStore.getState().getNode(workflowId, scopeId)
      expect(scopeNode?.config.selection).toMatchObject({
        well_ids: ['well-0'],
        dataset_name_filter: ['Raw LAS'],
        curve_name_filter: expect.arrayContaining(['GR', 'RT']),
      })
    })
    await waitFor(() => {
      expect(host.textContent).toContain('Ready for Data QC Audit')
    })
    // …and the emitted scope carries the selected inventory downstream.
    await waitFor(() => {
      const outputs = useWorkflowStore.getState().getNode(workflowId, scopeId)?.outputs as {
        scope?: { resolved?: Array<{ curve_id: string }> }
      }
      expect(outputs?.scope?.resolved?.map((row) => row.curve_id).sort()).toEqual(['curve-gr', 'curve-rt'])
    })
    // Unselecting a well sticks: nothing reselects it behind the user.
    const rows = [...host.querySelectorAll('div.cursor-pointer')]
    const wellRow = rows.find((row) => row.textContent?.includes('A-1'))
    expect(wellRow).not.toBeUndefined()
    await act(async () => {
      fireEvent.click(wellRow!)
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(useWorkflowStore.getState().getNode(workflowId, scopeId)?.config.selection).toMatchObject({
      well_ids: [],
    })
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(useWorkflowStore.getState().getNode(workflowId, scopeId)?.config.selection).toMatchObject({
      well_ids: [],
    })
    act(() => root.unmount())
    document.body.innerHTML = ''
    clearScopeOracleUniverseCache()
    clearScopeAutoSeedCache()
    useProjectStore.setState({ wells: [] })
  })
})

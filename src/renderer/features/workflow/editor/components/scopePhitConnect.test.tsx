// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ScopeOraclePanel } from './ScopeOraclePanel'
import { useWorkflowStore } from '../../store'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import {
  clearScopeOracleUniverseCache,
} from './useScopeOracleEffects'
import type { OracleUniverse } from '../contracts/scopeV1'

vi.mock('../../../../lib/fetchBackend', () => ({ fetchBackend: vi.fn() }))
vi.mock('../../../../lib/backendClient', () => ({ fetchBackendJson: vi.fn(() => new Promise(() => {})) }))
vi.mock('../../../user-nodes/api', () => ({ listUserNodes: vi.fn(async () => []) }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const PROJECT_ID = 'project-1'

function universeFor(measurement: string, curve: string): OracleUniverse {
  return {
    requirement: { axis: 'measurement', value: measurement },
    fetched_at: '2026-01-01T00:00:00.000Z',
    wells: [{ well_id: 'w1', well_name: 'A-1', field: 'F', operator: 'O', satisfies_requirement: true, matching_curve_count: 1 }],
    dataset_groups: [{ dataset_name: 'FINAL', dataset_type: 'log', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'd1', well_id: 'w1' }] }],
    curve_groups: [{ curve_name: curve, measurement, instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: `c-${curve}`, well_id: 'w1', dataset_id: 'd1', dataset_name: 'FINAL', point_count: 10, depth_min_md: 1000, depth_max_md: 1005 }] }],
    zones: [],
    stats: { total_wells: 1, matching_wells: 1, total_dataset_groups: 1, matching_dataset_groups: 1, total_curve_groups: 1, matching_curve_groups: 1, total_zones: 0, zones_with_overlap: 0 },
  }
}

const flush = () => act(async () => { await Promise.resolve() })

describe('scope consumer switch', () => {
  it('reseeds from the fresh density-neutron universe instead of sticking with stale curves', async () => {
    const { fetchBackend } = await import('../../../../lib/fetchBackend') as unknown as { fetchBackend: ReturnType<typeof vi.fn> }
    const curveFor = (value: string) => value === 'gamma_ray' ? 'GR' : value === 'bulk_density' ? 'RHOB' : 'NPHI'
    const pending = new Map<string, () => void>()
    fetchBackend.mockImplementation((_url: string, init?: { body?: string }) => {
      const value = JSON.parse(String(init?.body ?? '{}')).requirement?.value as string
      return new Promise((resolve) => {
        pending.set(value, () => resolve({ json: async () => universeFor(value, curveFor(value)) }))
      })
    })
    const resolveFetch = async (value: string) => {
      await act(async () => { pending.get(value)?.(); await Promise.resolve() })
    }

    clearScopeOracleUniverseCache()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], activeProject: { project_id: PROJECT_ID } } as never)
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    useWorkflowStore.setState({ activeWorkflowId: workflowId })
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, {
      selection: { well_ids: [], dataset_name_filter: [], curve_name_filter: [], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } },
    })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    const phitId = state.addNode(workflowId, 'phit', { x: 2, y: 0 })
    await act(async () => { state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' }) })

    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    const Harness = () => {
      const config = useWorkflowStore((s) => s.getWorkflow(workflowId)?.nodes.find((n) => n.id === scopeId)?.config ?? {})
      return <ScopeOraclePanel workflowId={workflowId} nodeId={scopeId} config={config} />
    }
    await act(async () => { root.render(<Harness />) })
    await resolveFetch('gamma_ray')
    await flush()
    expect(host.textContent).toContain('Ready')

    // Pre-warm complete: switch the Scope from Vshale to PHIT while the
    // density/neutron fetches are still in flight.
    await act(async () => {
      state.removeEdge(workflowId, state.getWorkflow(workflowId)?.edges.find((e) => e.targetNodeId === vshaleId)?.id ?? '')
      state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: phitId, targetPortId: 'scope' })
    })
    await flush()
    await resolveFetch('bulk_density')
    await resolveFetch('neutron_porosity')
    await flush()
    await flush()

    const scope = useWorkflowStore.getState().getNode(workflowId, scopeId)
    const selection = scope?.config.selection as { well_ids: string[]; curve_name_filter: string[] }
    expect(selection.well_ids).toEqual(['w1'])
    expect(selection.curve_name_filter).toEqual(expect.arrayContaining(['RHOB', 'NPHI']))
    expect(selection.curve_name_filter).not.toContain('GR')
    expect(host.textContent).toContain('Ready')
    expect(host.textContent).not.toContain('Blocked')
    await act(async () => { root.unmount() })
    document.body.innerHTML = ''
  })
})

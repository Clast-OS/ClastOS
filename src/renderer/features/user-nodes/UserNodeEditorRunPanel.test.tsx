// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '../../test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '../../shared/stores/projectStore'
import { emptyUserNodeContract } from './userNodeContractDraft'
import { useUserNodeEditorStore } from './userNodeEditorStore'
import type { UserNodeRunResult } from './types'

const state: { runs: Array<[string, Record<string, unknown>]>; saves: Array<[string, Record<string, unknown>]> } = { runs: [], saves: [] }
const result: UserNodeRunResult = {
  node_id: 'vsh',
  status: 'done',
  outputs: { summary: { ok: true } },
  duration_ms: 1,
  validation_errors: [],
  persisted_outputs: [{ curve_id: 'saved-1', curve_name: 'VSH', well_id: 'w1', dataset_id: 'd1', source_curve_id: 'c1' }],
}

vi.mock('../../lib/backendJson', () => ({
  fetchBackendJson: async () => ({
    requirement: { axis: 'measurement', value: 'gamma_ray' },
    fetched_at: 'now',
    wells: [{ well_id: 'w1', well_name: 'A-1', field: '', operator: '', satisfies_requirement: true, matching_curve_count: 1 }],
    dataset_groups: [{ dataset_name: 'FINAL', dataset_type: 'log', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'd1', well_id: 'w1' }] }],
    curve_groups: [{ curve_name: 'GR', measurement: 'gamma_ray', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'c1', well_id: 'w1', dataset_id: 'd1', dataset_name: 'FINAL', point_count: 3, depth_min_md: 1, depth_max_md: 2 }] }],
    zones: [],
    stats: { total_wells: 1, matching_wells: 1, total_dataset_groups: 1, matching_dataset_groups: 1, total_curve_groups: 1, matching_curve_groups: 1, total_zones: 0, zones_with_overlap: 0 },
  }),
}))

vi.mock('./api', () => ({
  runScopedAndPersistUserNode: async (nodeId: string, payload: Record<string, unknown>) => {
    state.saves.push([nodeId, payload])
    return result
  },
  runScopedUserNode: async (nodeId: string, payload: Record<string, unknown>) => {
    state.runs.push([nodeId, payload])
    return result
  },
}))

afterEach(() => {
  cleanup()
  state.runs = []
  state.saves = []
  useProjectStore.setState({ activeProject: null })
  useUserNodeEditorStore.setState({ lastRunOutput: null, lastRunTone: 'result' })
  document.body.innerHTML = ''
})

describe('UserNodeEditorRunPanel', () => {
  it('previews and saves scoped user-node output curves', async () => {
    let refreshes = 0
    const view = await renderPanel(async () => { refreshes += 1 })
    const preview = view.getByRole('button', { name: 'Preview' })
    await waitFor(() => expect((preview as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(preview)
    await waitFor(() => expect(state.runs[0][0]).toBe('vsh'))
    await waitFor(() => expect((state.runs[0][1].scope as { resolved: Array<{ curve_id: string }> }).resolved[0].curve_id).toBe('c1'))
    await waitFor(() => expect(useUserNodeEditorStore.getState().lastRunOutput).toBe('Run completed successfully.'))
    fireEvent.click(view.getByRole('button', { name: 'Run & Save' }))
    await waitFor(() => expect(state.saves[0][0]).toBe('vsh'))
    await waitFor(() => expect(state.saves[0][1].outputConfig).toEqual({ target: 'parent', suffix: '', onConflict: 'overwrite' }))
    await waitFor(() => expect(refreshes).toBe(1))
    view.unmount()
  }, 15000)
})

async function renderPanel(refreshProjectBrowser?: () => Promise<void>) {
  const { UserNodeEditorRunPanel } = await import('./UserNodeEditorRunPanel')
  useProjectStore.setState({ activeProject: project(), refreshProjectBrowser })
  return render(<UserNodeEditorRunPanel draft={draft()} />)
}

const project = () => ({ project_id: 'p1', project_name: 'Project', location: '', coordinate_system: 'EPSG:4326', unit_system: 'm' as const })
const draft = () => ({ ...emptyUserNodeContract(), id: 'vsh', inputs: [input()] })
const input = () => ({ id: 'gr', label: 'GR', type: 'Curve' as const, required: true, multiple: false, requirements: { dataset_types: [], measurements: ['gamma_ray'], curve_names: [] } })

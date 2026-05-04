// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '../../shared/stores/projectStore'
import { emptyUserNodeContract } from './userNodeContractDraft'
import { useUserNodeEditorStore } from './userNodeEditorStore'
import type { UserNodeRunResult } from './types'

const state: { runs: Array<[string, Record<string, unknown>]>; saves: Array<[string, Record<string, unknown>]> } = { runs: [], saves: [] }
const result: UserNodeRunResult = { node_id: 'vsh', status: 'done', outputs: { summary: { ok: true } }, duration_ms: 1, validation_errors: [], persisted_outputs: [{ curve_id: 'saved-1' }] }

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

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  state.runs = []; state.saves = []
  useProjectStore.setState({ activeProject: null })
  useUserNodeEditorStore.setState({ lastRunOutput: null, lastRunTone: 'result' })
  document.body.innerHTML = ''
})

describe('UserNodeEditorRunPanel', () => {
  it('previews and saves scoped user-node output curves', async () => {
    let refreshes = 0
    const { host, root } = await renderPanel(async () => { refreshes += 1 })
    const run = button(host, 'Preview')
    await act(async () => run?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(state.runs[0][0]).toBe('vsh')
    expect((state.runs[0][1].scope as { resolved: Array<{ curve_id: string }> }).resolved[0].curve_id).toBe('c1')
    expect(useUserNodeEditorStore.getState().lastRunOutput).toBe('Run completed successfully.')
    const save = button(host, 'Run & Save')
    await act(async () => save?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(state.saves[0][0]).toBe('vsh')
    expect(state.saves[0][1].outputConfig).toEqual({ target: 'parent', suffix: '', onConflict: 'overwrite' })
    expect(refreshes).toBe(1)
    await act(async () => root.unmount())
  })
})

async function renderPanel(refreshProjectBrowser?: () => Promise<void>) {
  const { UserNodeEditorRunPanel } = await import('./UserNodeEditorRunPanel')
  useProjectStore.setState({ activeProject: project(), refreshProjectBrowser })
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  await act(async () => { root.render(<UserNodeEditorRunPanel draft={draft()} />) })
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
  return { host, root }
}

const button = (host: HTMLElement, text: string) => Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes(text))
const project = () => ({ project_id: 'p1', project_name: 'Project', location: '', coordinate_system: 'EPSG:4326', unit_system: 'm' as const })
const draft = () => ({ ...emptyUserNodeContract(), id: 'vsh', inputs: [input()] })
const input = () => ({ id: 'gr', label: 'GR', type: 'Curve' as const, required: true, multiple: false, requirements: { dataset_types: [], measurements: ['gamma_ray'], curve_names: [] } })

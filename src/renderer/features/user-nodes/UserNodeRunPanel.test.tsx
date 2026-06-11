// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '../../test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserNodeRunResult } from './types'
import { userNodeFixture } from './userNodeTestFixture'

const mockedVi = vi as typeof vi & { mock: (path: string, factory: () => unknown) => void }
const blankResult = (): UserNodeRunResult => ({
  node_id: 'vsh', status: 'done', outputs: {}, duration_ms: 0,
  validation_errors: [], persisted_outputs: [],
})
const state: { calls: Array<[string, Record<string, unknown>]>; persistCalls: Array<[string, Record<string, unknown>]>; result: UserNodeRunResult } = {
  calls: [],
  persistCalls: [],
  result: blankResult(),
}

mockedVi.mock('./api', () => ({
  runUserNode: async (nodeId: string, payload: Record<string, unknown>) => {
    state.calls.push([nodeId, payload])
    return state.result
  },
  runAndPersistUserNode: async (nodeId: string, payload: Record<string, unknown>) => {
    state.persistCalls.push([nodeId, payload])
    return state.result
  },
}))

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  state.calls = []
  state.persistCalls = []
  state.result = blankResult()
})

async function renderPanel() {
  const { UserNodeRunPanel } = await import('./UserNodeRunPanel')
  return render(<UserNodeRunPanel node={userNodeFixture} />)
}

describe('UserNodeRunPanel', () => {
  it('runs the user node and shows a quiet success message', async () => {
    state.result = { node_id: 'vsh', status: 'done', outputs: { summary: { ok: true } }, duration_ms: 4, validation_errors: [], persisted_outputs: [] }
    const view = await renderPanel()
    fireEvent.click(view.getByRole('button', { name: 'Run' }))
    await waitFor(() => expect(state.calls).toEqual([['vsh', { context: { unit_system: 'm' }, inputs: {}, params: { gr_min: 10 } }]]))
    await waitFor(() => expect(view.container.textContent).toContain('Run completed successfully.'))
    view.unmount()
  }, 15000)

  it('runs and persists with output config', async () => {
    state.result = {
      node_id: 'vsh',
      status: 'done',
      outputs: {},
      duration_ms: 4,
      validation_errors: [],
      persisted_outputs: [{ curve_id: 'c1', curve_name: 'VSH', well_id: 'well-1', dataset_id: 'dataset-1', source_curve_id: 'curve-1' }],
    }
    const view = await renderPanel()
    fireEvent.click(view.getByRole('button', { name: 'Run & Save' }))
    await waitFor(() => expect(state.persistCalls[0][1].outputConfig).toEqual({ target: 'parent', suffix: '', onConflict: 'overwrite' }))
    await waitFor(() => expect(view.container.textContent).toContain('Run completed successfully.'))
    view.unmount()
  }, 15000)

  it('renders traceback responses', async () => {
    state.result = { node_id: 'vsh', status: 'error', outputs: null, traceback: 'RuntimeError: boom', duration_ms: 4, validation_errors: [], persisted_outputs: [] }
    const view = await renderPanel()
    fireEvent.click(view.getByRole('button', { name: 'Run' }))
    await waitFor(() => expect(view.container.textContent).toContain('RuntimeError: boom'))
    view.unmount()
  }, 15000)
})

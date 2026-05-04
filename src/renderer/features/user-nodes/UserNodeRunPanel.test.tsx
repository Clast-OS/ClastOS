// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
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

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
  state.calls = []
  state.persistCalls = []
  state.result = blankResult()
})

async function renderPanel() {
  const { UserNodeRunPanel } = await import('./UserNodeRunPanel')
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  await act(async () => { root.render(<UserNodeRunPanel node={userNodeFixture} />) })
  return { host, root }
}

const clickButton = async (host: HTMLElement, label: string) => {
  const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes(label))
  await act(async () => button?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}

describe('UserNodeRunPanel', () => {
  it('runs the user node and shows a quiet success message', async () => {
    state.result = { node_id: 'vsh', status: 'done', outputs: { summary: { ok: true } }, duration_ms: 4, validation_errors: [], persisted_outputs: [] }
    const { host, root } = await renderPanel()
    await clickButton(host, 'Run')
    expect(state.calls).toEqual([['vsh', { context: { unit_system: 'm' }, inputs: {}, params: { gr_min: 10 } }]])
    expect(host.textContent).toContain('Run completed successfully.')
    await act(async () => root.unmount())
  })

  it('runs and persists with output config', async () => {
    state.result = { node_id: 'vsh', status: 'done', outputs: {}, duration_ms: 4, validation_errors: [], persisted_outputs: [{ curve_id: 'c1' }] }
    const { host, root } = await renderPanel()
    await clickButton(host, 'Run & Save')
    expect(state.persistCalls[0][1].outputConfig).toEqual({ target: 'parent', suffix: '', onConflict: 'overwrite' })
    expect(host.textContent).toContain('Run completed successfully.')
    await act(async () => root.unmount())
  })

  it('renders traceback responses', async () => {
    state.result = { node_id: 'vsh', status: 'error', outputs: null, traceback: 'RuntimeError: boom', duration_ms: 4, validation_errors: [], persisted_outputs: [] }
    const { host, root } = await renderPanel()
    await clickButton(host, 'Run')
    expect(host.textContent).toContain('RuntimeError: boom')
    await act(async () => root.unmount())
  })
})

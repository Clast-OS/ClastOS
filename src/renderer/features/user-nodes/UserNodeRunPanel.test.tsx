// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserNodeRunResult } from './types'
import { userNodeFixture } from './userNodeTestFixture'

const mockedVi = vi as typeof vi & {
  mock: (path: string, factory: () => unknown) => void
}
const state: {
  calls: Array<[string, Record<string, unknown>]>
  result: UserNodeRunResult
} = {
  calls: [],
  result: { node_id: 'vsh', status: 'done', outputs: {}, duration_ms: 0, validation_errors: [] },
}

mockedVi.mock('./api', () => ({
  runUserNode: async (nodeId: string, payload: Record<string, unknown>) => {
    state.calls.push([nodeId, payload])
    return state.result
  },
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
  state.calls = []
  state.result = { node_id: 'vsh', status: 'done', outputs: {}, duration_ms: 0, validation_errors: [] }
})

async function renderPanel() {
  const { UserNodeRunPanel } = await import('./UserNodeRunPanel')
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  await act(async () => { root.render(<UserNodeRunPanel node={userNodeFixture} />) })
  return { host, root }
}

const clickRun = async (host: HTMLElement) => {
  const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('Run'))
  await act(async () => button?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}

describe('UserNodeRunPanel', () => {
  it('runs the user node and renders outputs', async () => {
    state.result = { node_id: 'vsh', status: 'done', outputs: { summary: { ok: true } }, duration_ms: 4, validation_errors: [] }
    const { host, root } = await renderPanel()
    await clickRun(host)
    expect(state.calls).toEqual([['vsh', { context: { unit_system: 'm' }, inputs: {}, params: { gr_min: 10 } }]])
    expect(host.textContent).toContain('"ok": true')
    await act(async () => root.unmount())
  })

  it('renders traceback responses', async () => {
    state.result = { node_id: 'vsh', status: 'error', outputs: null, traceback: 'RuntimeError: boom', duration_ms: 4, validation_errors: [] }
    const { host, root } = await renderPanel()
    await clickRun(host)
    expect(host.textContent).toContain('RuntimeError: boom')
    await act(async () => root.unmount())
  })
})

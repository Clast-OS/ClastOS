// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '../../../shared/stores/appStore'

const mockedVi = vi as typeof vi & {
  mock: (path: string, factory: () => unknown) => void
}
const mocks = {
  sinceCalls: [] as number[],
  startChat: vi.fn(async () => ({ thread_id: 'thread-1', status: 'started' })),
}

mockedVi.mock('../api', () => ({
  approveAction: vi.fn(async () => ({ status: 'approved' })),
  cancelChat: vi.fn(async () => ({ status: 'cancelling' })),
  deleteThread: vi.fn(async () => undefined),
  listProfilesWithSecrets: vi.fn(async () => [{ id: 'profile-1', name: 'Local', provider_kind: 'ollama', auth_mode: 'api_key', base_url: '', model: 'llama3', stability: 'GA', is_default: true, has_secret: false }]),
  listThreads: vi.fn(async () => []),
  rejectAction: vi.fn(async () => ({ status: 'rejected' })),
  startChat: mocks.startChat,
  subscribeToEvents: vi.fn((_threadId, onEvent, since = 0) => {
    mocks.sinceCalls.push(since)
    const events = since === 0
      ? [['user', 'hi'], ['assistant', 'Hello! How can I assist you today?']]
      : [['user', 'show GR'], ['assistant', 'Here is the GR summary.']]
    events.forEach(([kind, content]) => onEvent({ kind, payload: { content }, at: mocks.sinceCalls.length }))
    onEvent({ kind: 'done', payload: {}, at: mocks.sinceCalls.length })
    return () => undefined
  }),
}))
mockedVi.mock('./AgentComposer', () => ({
  AgentComposer: ({
    disabled,
    onCancel,
    onSend,
  }: {
    disabled: boolean
    onCancel: () => void
    onSend: (message: string) => Promise<void>
  }) => (
    <div>
      <button disabled={disabled} onClick={() => void onSend('hi')}>Send hi</button>
      <button disabled={disabled} onClick={() => void onSend('show GR')}>Send GR</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  ),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  mocks.sinceCalls.length = 0
  useAppStore.setState({ agentPanelOpen: false })
  document.body.innerHTML = ''
})

describe('AgentPanel', () => {
  it('subscribes from the current event count for follow-up turns', async () => {
    const { AgentPanel } = await import('./AgentPanel')
    useAppStore.setState({ agentPanelOpen: true })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => { root.render(<AgentPanel />) })
    await act(async () => { await Promise.resolve() })
    const click = async (label: string) => {
      const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === label)
      await act(async () => button?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    }
    await click('Send hi')
    await click('Send GR')
    expect(mocks.sinceCalls).toEqual([0, 3])
    expect(host.textContent).toContain('show GR')
    expect(host.textContent).toContain('Here is the GR summary.')
    await act(async () => root.unmount())
  })
})

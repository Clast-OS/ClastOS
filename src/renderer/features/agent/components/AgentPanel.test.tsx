// @vitest-environment jsdom
import { vi } from 'vitest'
import { render, screen, act } from '../../../test-utils'
import userEvent from '@testing-library/user-event'
import { subscribeToEvents } from '../api'
import { AgentPanel } from './AgentPanel'
import { useAppStore } from '../../../shared/stores/appStore'

const subscribeMock = subscribeToEvents as typeof subscribeToEvents & {
  mock: { calls: Array<[string, (event: unknown) => void, number?]> }
}

vi.mock('../api', () => {
  let eventBatch = 0
  return {
  approveAction: vi.fn(async () => ({ status: 'approved' })),
  cancelChat: vi.fn(async () => ({ status: 'cancelling' })),
  deleteThread: vi.fn(async () => undefined),
  listProfilesWithSecrets: vi.fn(async () => [{
    id: 'profile-1', name: 'Local', provider_kind: 'ollama',
    auth_mode: 'api_key', base_url: '', model: 'llama3',
    stability: 'GA', is_default: true, has_secret: false,
  }]),
    listThreads: vi.fn(async () => []),
  rejectAction: vi.fn(async () => ({ status: 'rejected' })),
    startChat: vi.fn(async () => ({ thread_id: 'thread-1', status: 'started' })),
  subscribeToEvents: vi.fn((_threadId, onEvent, since = 0) => {
      eventBatch += 1
      const at = eventBatch
    const events = since === 0
      ? [['user', 'hi'], ['assistant', 'Hello! How can I assist you today?']]
      : [['user', 'show GR'], ['assistant', 'Here is the GR summary.']]
      events.forEach(([kind, content]) => onEvent({ kind, payload: { content }, at }))
      onEvent({ kind: 'done', payload: {}, at })
    return () => undefined
  }),
  }
})

vi.mock('./AgentComposer', () => ({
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

Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  subscribeMock.mock.calls.length = 0
  useAppStore.setState({ agentPanelOpen: false, rightDockView: 'properties', agentThreadId: null, agentThreadTitle: '' })
})
describe('AgentPanel', () => {
  it('rehydrates the persisted active thread when reopened', async () => {
    useAppStore.setState({ agentPanelOpen: true, agentThreadId: 'thread-1', agentThreadTitle: 'Saved thread' })

    render(<AgentPanel />)
    await act(async () => { await Promise.resolve() })

    expect(subscribeMock.mock.calls.map(([, , since]) => since ?? 0)).toEqual([0])
    expect(screen.getByText('hi')).toBeTruthy()
    expect(screen.getByText('Hello! How can I assist you today?')).toBeTruthy()
  })

  it('subscribes from the current event count for follow-up turns', async () => {
    const user = userEvent.setup()
    useAppStore.setState({ agentPanelOpen: true })

    render(<AgentPanel />)
    await act(async () => { await Promise.resolve() })

    const hiButton = screen.getByRole('button', { name: /send hi/i })
    const grButton = screen.getByRole('button', { name: /send gr/i })

    await user.click(hiButton)
    await user.click(grButton)

    expect(subscribeMock.mock.calls.map(([, , since]) => since ?? 0)).toEqual([0, 3])
    expect(screen.getByText('show GR')).toBeTruthy()
    expect(screen.getByText('Here is the GR summary.')).toBeTruthy()
  })
})

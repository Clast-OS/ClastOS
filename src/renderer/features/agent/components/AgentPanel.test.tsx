import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, act } from '../../../test-utils'
import userEvent from '@testing-library/user-event'
import { AgentPanel } from './AgentPanel'
import { useAppStore } from '../../../shared/stores/appStore'

const { mockState } = vi.hoisted(() => ({
  mockState: {
    sinceCalls: [] as number[],
    startChat: vi.fn(async () => ({ thread_id: 'thread-1', status: 'started' })),
  }
}))

vi.mock('../api', () => ({
  approveAction: vi.fn(async () => ({ status: 'approved' })),
  cancelChat: vi.fn(async () => ({ status: 'cancelling' })),
  deleteThread: vi.fn(async () => undefined),
  listProfilesWithSecrets: vi.fn(async () => [{ 
    id: 'profile-1', 
    name: 'Local', 
    provider_kind: 'ollama', 
    auth_mode: 'api_key', 
    base_url: '', 
    model: 'llama3', 
    stability: 'GA', 
    is_default: true, 
    has_secret: false 
  }]),
  listThreads: vi.fn(async () => []),
  rejectAction: vi.fn(async () => ({ status: 'rejected' })),
  startChat: mockState.startChat,
  subscribeToEvents: vi.fn((_threadId, onEvent, since = 0) => {
    mockState.sinceCalls.push(since)
    const events = since === 0
      ? [['user', 'hi'], ['assistant', 'Hello! How can I assist you today?']]
      : [['user', 'show GR'], ['assistant', 'Here is the GR summary.']]
    events.forEach(([kind, content]) => onEvent({ kind, payload: { content }, at: mockState.sinceCalls.length }))
    onEvent({ kind: 'done', payload: {}, at: mockState.sinceCalls.length })
    return () => undefined
  }),
}))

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

// Mock scrollIntoView
Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  mockState.sinceCalls.length = 0
  useAppStore.setState({ agentPanelOpen: false })
})

describe('AgentPanel', () => {
  it('subscribes from the current event count for follow-up turns', async () => {
    const user = userEvent.setup()
    useAppStore.setState({ agentPanelOpen: true })

    render(<AgentPanel />)

    // Wait for initial load
    await act(async () => {
      await Promise.resolve()
    })

    const hiButton = screen.getByRole('button', { name: /send hi/i })
    const grButton = screen.getByRole('button', { name: /send gr/i })

    await user.click(hiButton)
    await user.click(grButton)

    expect(mockState.sinceCalls).toEqual([0, 3])
    expect(screen.getByText('show GR')).toBeInTheDocument()
    expect(screen.getByText('Here is the GR summary.')).toBeInTheDocument()
  })
})

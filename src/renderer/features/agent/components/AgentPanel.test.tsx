// @vitest-environment jsdom
import { vi } from 'vitest'
import { render, screen, act } from '../../../test-utils'
import userEvent from '@testing-library/user-event'
import { listThreads, subscribeToEvents } from '../api'
import { AgentPanel } from './AgentPanel'
import { useAppStore } from '../../../shared/stores/appStore'

let threadSummaries: Array<{ thread_id: string; profile_id: string; title: string; created_at: number }> = []

const subscribeMock = subscribeToEvents as typeof subscribeToEvents & {
  mock: { calls: Array<[string, (event: unknown) => void, number?]> }
}
const listThreadsMock = listThreads as typeof listThreads & {
  mock: { calls: Array<[]> }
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
    listThreads: vi.fn(async () => threadSummaries),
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

vi.mock('../context/buildAtomicUiStateSnapshot', () => ({
  buildAtomicUiStateSnapshot: () => ({
    snapshot_version: 1,
    snapshot_id: 'snap-1',
    created_at: '2026-05-18T00:00:00Z',
    source: 'send_atomic',
    project_context: { project_id: 'project-1', active_project_name: 'Demo', working_directory: '/tmp/demo', unit_system: 'ft', active_view: 'wellCanvas' },
    active_hierarchy: { well_id: 'well-1', well_name: 'CRAIGS', dataset_id: null, selected_zone_id: null, selected_curve_id: 'curve-1', selected_curve_name: 'GR', selected_workflow_node_id: null, canvas_id: 'canvas-1' },
    viewport_state: { active_canvas_id: 'canvas-1', visible_curve_ids: ['curve-1'], track_scales: {}, depth_range: { top: 1000, base: 1100, unit: 'ft' } },
    selection_context: { active_workflow_id: null, selected_node_id: null, properties_type: 'curve', properties_target_id: 'curve-1', selected_depth_range: { top: null, base: null, unit: null, source: null } },
    app_lifecycle: { is_dirty: false, pending_edits_exist: false },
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

Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  threadSummaries = []
  subscribeMock.mock.calls.length = 0
  listThreadsMock.mock.calls.length = 0
  useAppStore.setState({ agentPanelOpen: false, rightDockView: 'properties', agentThreadId: null, agentThreadTitle: '' })
})
describe('AgentPanel', () => {
  it('rehydrates the persisted active thread when reopened', async () => {
    threadSummaries = [{ thread_id: 'thread-1', profile_id: 'profile-1', title: 'Saved thread', created_at: 1 }]
    useAppStore.setState({ agentPanelOpen: true, agentThreadId: 'thread-1', agentThreadTitle: 'Saved thread' })

    render(<AgentPanel />)
    await act(async () => { await Promise.resolve() })

    expect(subscribeMock.mock.calls.map(([, , since]) => since ?? 0)).toEqual([0])
    expect(screen.getByText('hi')).toBeTruthy()
    expect(screen.getByText('Hello! How can I assist you today?')).toBeTruthy()
  })

  it('clears a missing persisted thread instead of replaying a 404 subscription', async () => {
    useAppStore.setState({ agentPanelOpen: true, agentThreadId: 'missing-thread', agentThreadTitle: 'Missing thread' })

    render(<AgentPanel />)
    await act(async () => { await Promise.resolve() })

    expect(subscribeMock.mock.calls.length).toBe(0)
    expect(useAppStore.getState().agentThreadId).toBe(null)
  })

  it('subscribes from the current event count for follow-up turns', async () => {
    const user = userEvent.setup()
    threadSummaries = [{ thread_id: 'thread-1', profile_id: 'profile-1', title: 'Saved thread', created_at: 1 }]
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

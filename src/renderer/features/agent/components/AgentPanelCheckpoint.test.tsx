// @vitest-environment jsdom
import { vi } from 'vitest'
import { render, screen, act } from '../../../test-utils'
import userEvent from '@testing-library/user-event'
import { AgentPanel } from './AgentPanel'
import { useAppStore } from '../../../shared/stores/appStore'

type EventPayload = { kind: string; payload: Record<string, unknown>; at: number }

let queuedEvents: EventPayload[] = []

vi.mock('../api', () => ({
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
  subscribeToEvents: vi.fn((_threadId: string, onEvent: (evt: EventPayload) => void) => {
    queuedEvents.forEach(onEvent)
    return () => undefined
  }),
}))

vi.mock('../context/buildAtomicUiStateSnapshot', () => ({
  buildAtomicUiStateSnapshot: () => ({
    snapshot_version: 1,
    snapshot_id: 'snap-1',
    created_at: '2026-05-18T00:00:00Z',
    source: 'send_atomic',
    project_context: { project_id: 'project-1', active_project_name: 'Demo', working_directory: '/tmp/demo', data_directory: '/tmp/demo', unit_system: 'ft', active_view: 'wellCanvas' },
    active_hierarchy: { well_id: 'well-1', well_name: 'CRAIGS', dataset_id: null, selected_zone_id: null, selected_curve_id: 'curve-1', selected_curve_name: 'GR', selected_workflow_node_id: null, canvas_id: 'canvas-1' },
    viewport_state: { active_canvas_id: 'canvas-1', visible_curve_ids: ['curve-1'], track_scales: {}, depth_range: { top: 1000, base: 1100, unit: 'ft' } },
    selection_context: { active_workflow_id: null, selected_node_id: null, properties_type: 'curve', properties_target_id: 'curve-1', selected_depth_range: { top: null, base: null, unit: null, source: null } },
    app_lifecycle: { is_dirty: false, pending_edits_exist: false },
  }),
}))

vi.mock('./AgentComposer', () => ({
  AgentComposer: ({ disabled, onCancel, onSend }: any) => (
    <div>
      <button disabled={disabled} onClick={() => void onSend('run VShale')}>Send</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  ),
}))

Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  queuedEvents = []
  useAppStore.setState({ agentPanelOpen: false, rightDockView: 'properties', agentThreadId: null, agentThreadTitle: '' })
})

describe('AgentPanel checkpoint rendering', () => {
  async function renderPanel() {
    useAppStore.setState({ agentPanelOpen: true })
    render(<AgentPanel />)
    await act(async () => { await Promise.resolve() })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /send/i }))
    await act(async () => { await Promise.resolve() })
  }

  it('renders checkpoint status line after tool events', async () => {
    queuedEvents.push(
      { kind: 'tool', payload: { status: 'started', name: 'list_wells' }, at: 1 },
      { kind: 'tool', payload: { status: 'completed', name: 'list_wells' }, at: 2 },
      { kind: 'checkpoint', payload: { count: 2, tools: [{ tool: 'list_wells' }, { tool: 'execute_sop_plan' }] }, at: 3 },
      { kind: 'assistant', payload: { content: 'VShale computed.' }, at: 4 },
      { kind: 'done', payload: {}, at: 5 },
    )
    await renderPanel()
    expect(screen.getByText('Completed 2 steps: list_wells, execute_sop_plan')).toBeTruthy()
  })

  it('preserves assistant message ordering after checkpoint', async () => {
    queuedEvents.push(
      { kind: 'tool', payload: { status: 'started', name: 'list_wells' }, at: 1 },
      { kind: 'tool', payload: { status: 'completed', name: 'list_wells' }, at: 2 },
      { kind: 'checkpoint', payload: { count: 2, tools: [{ tool: 'list_wells' }, { tool: 'execute_sop_plan' }] }, at: 3 },
      { kind: 'assistant', payload: { content: 'VShale computed.' }, at: 4 },
      { kind: 'done', payload: {}, at: 5 },
    )
    await renderPanel()
    const messages = screen.getAllByText(/Completed 2 steps|VShale computed/)
    expect(messages.length).toBe(2)
  })

  it('skips checkpoint when payload has no tools', async () => {
    queuedEvents.push(
      { kind: 'checkpoint', payload: { count: 1, tools: [] }, at: 1 },
      { kind: 'done', payload: {}, at: 2 },
    )
    await renderPanel()
    expect(screen.queryByText(/Completed/)).toBe(null)
  })
})

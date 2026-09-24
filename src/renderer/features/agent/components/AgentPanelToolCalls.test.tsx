// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { useAppStore } from '../../../shared/stores/appStore'

const mockedVi = vi as typeof vi & {
  mock: (path: string, factory: () => unknown) => void
}

mockedVi.mock('../api', () => ({
  approveAction: vi.fn(async () => ({ status: 'approved' })),
  cancelChat: vi.fn(async () => ({ status: 'cancelling' })),
  deleteThread: vi.fn(async () => undefined),
  listProfilesWithSecrets: vi.fn(async () => [{ id: 'p1', name: 'Local', provider_kind: 'ollama', auth_mode: 'api_key', base_url: '', model: 'llama3', stability: 'GA', is_default: true, has_secret: false }]),
  listThreads: vi.fn(async () => []),
  rejectAction: vi.fn(async () => ({ status: 'rejected' })),
  startChat: vi.fn(async () => ({ thread_id: 'thread-1', status: 'started' })),
  subscribeToEvents: vi.fn((_threadId, onEvent) => {
    onEvent({ kind: 'user', payload: { content: 'show GR' }, at: 1 })
    onEvent({ kind: 'assistant', payload: { content: 'Turn 1 - Gathering Information', tool_calls: [{ id: 'tc1' }] }, at: 2 })
    onEvent({ kind: 'tool', payload: { name: 'scope_oracle', content: '{"status":"ok"}' }, at: 3 })
    onEvent({ kind: 'assistant', payload: { content: 'Here is the GR summary.' }, at: 4 })
    onEvent({ kind: 'done', payload: {}, at: 5 })
    return () => undefined
  }),
}))

mockedVi.mock('../context/buildAtomicUiStateSnapshot', () => ({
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

mockedVi.mock('./AgentComposer', () => ({
  AgentComposer: ({ onSend }: { onSend: (message: string) => Promise<void> }) => (
    <button onClick={() => void onSend('show GR')}>Send</button>
  ),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  useAppStore.setState({ agentPanelOpen: false, rightDockView: 'properties', agentThreadId: null, agentThreadTitle: '' })
  document.body.innerHTML = ''
})

it('hides assistant planning text when the message only scaffolds tool calls', async () => {
  const { AgentPanel } = await import('./AgentPanel')
  useAppStore.setState({ agentPanelOpen: true })
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  await act(async () => { root.render(<AgentPanel />) })
  await act(async () => { await Promise.resolve() })
  const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Send')
  await act(async () => {
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await Promise.resolve()
    await Promise.resolve()
  })
  expect(host.textContent).toContain('show GR')
  expect(host.textContent).toContain('Here is the GR summary.')
  expect(host.textContent?.includes('Gathering Information')).toBe(false)
  await act(async () => root.unmount())
}, 15000)

// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { useAgentAutoApproveStore } from '../agentAutoApproveStore'
import { useAppStore } from '../../../shared/stores/appStore'

vi.mock('../api', () => ({
  approveAction: vi.fn(async () => ({ status: 'approved' })),
  cancelChat: vi.fn(async () => ({ status: 'cancelling' })),
  deleteThread: vi.fn(async () => undefined),
  listProfilesWithSecrets: vi.fn(async () => [{ id: 'p1', name: 'Local', provider_kind: 'ollama', auth_mode: 'api_key', base_url: '', model: 'llama3', stability: 'GA', is_default: true, has_secret: false }]),
  listThreads: vi.fn(async () => []),
  rejectAction: vi.fn(async () => ({ status: 'rejected' })),
  startChat: vi.fn(async () => ({ thread_id: 'thread-1', status: 'started' })),
  subscribeToEvents: vi.fn((_threadId, onEvent) => {
    onEvent({ kind: 'approval_required', payload: { approval_id: 'call-1', name: 'execute_sop_plan', kind: 'operator', arguments: '{"command":"/VShale_for_CRAIGS","write_enabled":true}' }, at: 1 })
    onEvent({ kind: 'assistant', payload: { content: 'I found the SOP execution path and it is ready to run, but it needs approval before writing curves to the project. Approve the operator action to persist the outputs.' }, at: 2 })
    onEvent({ kind: 'tool', payload: { name: 'execute_sop_plan', tool_call_id: 'call-1', status: 'completed', content: '{"status":"done","persisted_outputs":[]}' }, at: 3 })
    onEvent({ kind: 'assistant', payload: { content: 'I executed the SOP.' }, at: 4 })
    onEvent({ kind: 'done', payload: {}, at: 5 })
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
  AgentComposer: ({ onSend }: { onSend: (message: string) => Promise<void> }) => (
    <button onClick={() => void onSend('run sop')}>Send</button>
  ),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  useAgentAutoApproveStore.setState({ agentAutoApprove: false })
  useAppStore.setState({ agentPanelOpen: false, rightDockView: 'properties', agentThreadId: null, agentThreadTitle: '' })
  document.body.innerHTML = ''
})

it('clears replayed approval cards after the matching tool completes', async () => {
  const { AgentPanel } = await import('./AgentPanel')
  useAgentAutoApproveStore.setState({ agentAutoApprove: true })
  useAppStore.setState({ agentPanelOpen: true })
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  await act(async () => { root.render(<AgentPanel />) })
  const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Send')
  await act(async () => {
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await Promise.resolve()
  })
  expect(host.textContent).toContain('I executed the SOP.')
  expect(host.textContent).not.toContain('needs approval before writing curves to the project')
  expect(host.textContent).not.toContain('Approval Required')
  await act(async () => root.unmount())
}, 15000)

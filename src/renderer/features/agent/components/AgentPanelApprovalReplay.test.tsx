// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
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
    onEvent({ kind: 'tool', payload: { name: 'execute_sop_plan', tool_call_id: 'call-1', status: 'completed', content: '{"status":"done","persisted_outputs":[]}' }, at: 2 })
    onEvent({ kind: 'assistant', payload: { content: 'I executed the SOP.' }, at: 3 })
    onEvent({ kind: 'done', payload: {}, at: 4 })
    return () => undefined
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
  useAppStore.setState({ agentPanelOpen: false, rightDockView: 'properties', agentThreadId: null, agentThreadTitle: '' })
  document.body.innerHTML = ''
})

it('clears replayed approval cards after the matching tool completes', async () => {
  const { AgentPanel } = await import('./AgentPanel')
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
  expect(host.textContent).not.toContain('Approval Required')
  await act(async () => root.unmount())
})

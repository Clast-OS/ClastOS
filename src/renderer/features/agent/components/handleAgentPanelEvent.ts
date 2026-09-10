import type { Dispatch, SetStateAction } from 'react'
import { refreshProjectBrowserForToolEvent } from '../agentProjectRefresh'
import { useAgentAutoApproveStore } from '../agentAutoApproveStore'
import { isApprovalPlaceholder } from '../approvalPlaceholder'
import { dispatchAgentUiAction } from '../dispatchUiAction'
import { toolUiAction } from '../toolUiAction'
import type { AgentApproval, AgentEvent, AgentUiAction, UiMessage } from '../types'
import { msgId } from './agentPanelTypes'

interface Args {
  event: AgentEvent
  busyRef: { current: boolean }
  unsubRef: { current: (() => void) | null }
  loadThreads: () => void
  applyUiEffects?: boolean
  setBusy: (busy: boolean) => void
  setMessages: Dispatch<SetStateAction<UiMessage[]>>
  setPendingApproval: Dispatch<SetStateAction<AgentApproval | null>>
  setToolEvents: Dispatch<SetStateAction<AgentEvent[]>>
}

export function handleAgentPanelEvent(args: Args) {
  const { applyUiEffects = true, busyRef, event, loadThreads, setBusy, setMessages, setPendingApproval, setToolEvents, unsubRef } = args
  const { kind, payload } = event
  if (kind === 'user') return setMessages((prev) => [...prev, { id: msgId(), role: 'user', content: String(payload.content ?? '') }])
  if (kind === 'assistant') {
    const content = String(payload.content ?? '')
    if (!content || useAgentAutoApproveStore.getState().agentAutoApprove && isApprovalPlaceholder(content)) return
    return setMessages((prev) => [...prev, { id: msgId(), role: 'assistant', content, toolCalls: payload.tool_calls as unknown[] }])
  }
  if (kind === 'tool') {
    setToolEvents((prev) => [...prev, event])
    if (['completed', 'rejected', 'error'].includes(String(payload.status ?? ''))) setPendingApproval((prev) => prev?.approval_id === String(payload.tool_call_id ?? '') ? null : prev)
    if (applyUiEffects) {
      refreshProjectBrowserForToolEvent(event)
      const action = toolUiAction(event)
      if (action) void dispatchAgentUiAction(action)
    }
    return
  }
  if (kind === 'checkpoint') {
    const count = payload.count as number
    const tools = payload.tools as Array<{ tool: string }> | undefined
    const content = tools?.length ? `Completed ${count} step${count > 1 ? 's' : ''}: ${tools.map((item) => item.tool).join(', ')}` : ''
    if (content) setMessages((prev) => [...prev, { id: msgId(), role: 'checkpoint', content }])
    return
  }
  if (kind === 'ui_action') {
    if (applyUiEffects) return void dispatchAgentUiAction(payload as unknown as AgentUiAction)
    return
  }
  if (kind === 'approval_required') return setPendingApproval(payload as unknown as AgentApproval)
  if (kind === 'error' || kind === 'cancelled') {
    setMessages((prev) => [...prev, { id: msgId(), role: 'error', content: kind === 'cancelled' ? 'Cancelled.' : String(payload.message ?? 'Unknown error') }])
    busyRef.current = false
    setBusy(false)
    return
  }
  if (kind !== 'done') return
  setPendingApproval(null)
  if (!busyRef.current) return
  busyRef.current = false
  setBusy(false)
  unsubRef.current?.()
  unsubRef.current = null
  loadThreads()
}

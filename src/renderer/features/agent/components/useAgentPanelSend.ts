import type { Dispatch, SetStateAction } from 'react'
import { useCallback } from 'react'
import { providerNeedsSecret } from '../providerAuth'
import { buildAtomicUiStateSnapshot } from '../context/buildAtomicUiStateSnapshot'
import { startChat, subscribeToEvents } from '../api'
import type { AgentApproval, AgentEvent, AgentProfile, UiMessage } from '../types'
import { msgId } from './agentPanelTypes'

export function useAgentPanelSend(args: {
  profile: AgentProfile | null
  busy: boolean
  threadId: string | null
  threadTitle: string
  setAgentThread: (threadId: string, title: string) => void
  busyRef: { current: boolean }
  unsubRef: { current: (() => void) | null }
  eventCountRef: { current: number }
  handleEvent: (event: AgentEvent) => void
  setBusy: (busy: boolean) => void
  setMessages: Dispatch<SetStateAction<UiMessage[]>>
  setPendingApproval: Dispatch<SetStateAction<AgentApproval | null>>
  setPanelView: (view: 'chat') => void
}) {
  return useCallback(async (message: string) => {
    if (!args.profile || args.busy) return
    const error = providerNeedsSecret(args.profile.provider_kind) && !args.profile.has_secret
      ? 'No API key is saved for the default provider. Open Settings → Model Providers, add the key, and update the profile.'
      : !args.profile.model
        ? 'No model is saved for the default provider. Open Settings → Model Providers, load or enter a model, then update the profile.'
        : null
    if (error) return args.setMessages((prev) => [...prev, { id: msgId(), role: 'error', content: error }])
    args.busyRef.current = true
    args.setBusy(true)
    args.setPendingApproval(null)
    args.setPanelView('chat')
    try {
      const snapshot = buildAtomicUiStateSnapshot()
      const { thread_id } = await startChat(args.profile.id, message, args.threadId ?? undefined, snapshot)
      const since = thread_id === args.threadId ? args.eventCountRef.current : 0
      args.setAgentThread(thread_id, thread_id === args.threadId ? args.threadTitle : '')
      args.unsubRef.current?.()
      args.unsubRef.current = subscribeToEvents(thread_id, args.handleEvent, since)
    } catch (err) {
      args.setMessages((prev) => [...prev, { id: msgId(), role: 'error', content: err instanceof Error ? err.message : 'Failed to start chat' }])
      args.busyRef.current = false
      args.setBusy(false)
    }
  }, [args])
}

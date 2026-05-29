import type { Dispatch, SetStateAction } from 'react'
import { useCallback } from 'react'
import { approveAction, cancelChat, deleteThread, rejectAction, subscribeToEvents } from '../api'
import type { AgentApproval, AgentThreadSummary, AgentEvent, UiMessage } from '../types'
import type { PanelView } from './agentPanelTypes'

export function useAgentThreadActions(args: {
  threadId: string | null
  setAgentThread: (threadId: string, title: string) => void
  clearAgentThread: () => void
  handleEvent: (event: AgentEvent) => void
  busyRef: { current: boolean }
  unsubRef: { current: (() => void) | null }
  eventCountRef: { current: number }
  loadThreads: () => void
  setBusy: (busy: boolean) => void
  setMessages: Dispatch<SetStateAction<UiMessage[]>>
  setToolEvents: Dispatch<SetStateAction<AgentEvent[]>>
  setPendingApproval: Dispatch<SetStateAction<AgentApproval | null>>
  setPanelView: Dispatch<SetStateAction<PanelView>>
  pendingApproval: AgentApproval | null
}) {
  const reset = useCallback(() => {
    args.unsubRef.current?.()
    args.unsubRef.current = null
    args.eventCountRef.current = 0
    args.clearAgentThread()
    args.setMessages([])
    args.setToolEvents([])
    args.setPendingApproval(null)
    args.busyRef.current = false
    args.setBusy(false)
    args.setPanelView('chat')
  }, [args])
  const onApprove = useCallback(async () => {
    if (!args.pendingApproval) return
    args.setPendingApproval(null)
    await approveAction(args.pendingApproval.approval_id)
  }, [args])
  const onReject = useCallback(async () => {
    if (!args.pendingApproval) return
    args.setPendingApproval(null)
    await rejectAction(args.pendingApproval.approval_id)
  }, [args])
  const onCancel = useCallback(() => {
    args.unsubRef.current?.()
    args.unsubRef.current = null
    if (args.threadId) void cancelChat(args.threadId).catch(() => undefined)
    args.busyRef.current = false
    args.setBusy(false)
    args.setPendingApproval(null)
  }, [args])
  const onOpenThread = useCallback((summary: AgentThreadSummary) => {
    reset()
    args.setAgentThread(summary.thread_id, summary.title)
    args.unsubRef.current = subscribeToEvents(summary.thread_id, args.handleEvent, 0)
  }, [args, reset])
  const onDeleteThread = useCallback(async (threadId: string) => {
    await deleteThread(threadId).catch(() => undefined)
    if (threadId === args.threadId) reset()
    args.loadThreads()
  }, [args, reset])
  return { onApprove, onCancel, onDeleteThread, onNewThread: reset, onOpenThread, onReject }
}

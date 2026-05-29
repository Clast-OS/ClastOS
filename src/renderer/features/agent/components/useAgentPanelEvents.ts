import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useEffect } from 'react'
import { subscribeToEvents } from '../api'
import type { AgentApproval, AgentEvent, UiMessage } from '../types'
import { handleAgentPanelEvent } from './handleAgentPanelEvent'

export function useAgentPanelEvents(args: {
  open: boolean
  threadId: string | null
  threadsLoaded: boolean
  messages: UiMessage[]
  toolEvents: AgentEvent[]
  busyRef: { current: boolean }
  unsubRef: { current: (() => void) | null }
  eventCountRef: { current: number }
  loadThreads: () => void
  setBusy: (busy: boolean) => void
  setMessages: Dispatch<SetStateAction<UiMessage[]>>
  setPendingApproval: Dispatch<SetStateAction<AgentApproval | null>>
  setToolEvents: Dispatch<SetStateAction<AgentEvent[]>>
}) {
  const handleEvent = useCallback((event: AgentEvent) => {
    args.eventCountRef.current += 1
    handleAgentPanelEvent({ ...args, event })
  }, [args])

  useEffect(() => () => { args.unsubRef.current?.() }, [args.unsubRef])
  useEffect(() => {
    if (!args.open || !args.threadId || !args.threadsLoaded) return
    if (args.unsubRef.current || args.busyRef.current) return
    if (args.messages.length || args.toolEvents.length || args.eventCountRef.current) return
    args.unsubRef.current = subscribeToEvents(args.threadId, handleEvent, 0)
  }, [args, handleEvent])
  useEffect(() => {
    const reconnect = () => {
      if (!args.threadId || !args.busyRef.current || args.unsubRef.current) return
      args.unsubRef.current = subscribeToEvents(args.threadId, handleEvent, args.eventCountRef.current)
    }
    document.addEventListener('visibilitychange', reconnect)
    const unsub = window.electronAPI?.onSystemResume?.(reconnect) ?? (() => undefined)
    return () => {
      document.removeEventListener('visibilitychange', reconnect)
      unsub()
    }
  }, [args, handleEvent])
  return handleEvent
}

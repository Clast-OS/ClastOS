import { useCallback, useEffect, useState } from 'react'
import { listProfilesWithSecrets, listThreads } from '../api'
import type { AgentApproval, AgentEvent, AgentProfile, AgentThreadSummary, UiMessage } from '../types'
import type { PanelView } from './agentPanelTypes'

interface Args {
  open: boolean
  threadId: string | null
  setAgentThread: (threadId: string, title: string) => void
  clearAgentThread: () => void
}

export function useAgentPanelState({ open, threadId, setAgentThread, clearAgentThread }: Args) {
  const [profiles, setProfiles] = useState<AgentProfile[]>([])
  const [threads, setThreads] = useState<AgentThreadSummary[]>([])
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [toolEvents, setToolEvents] = useState<AgentEvent[]>([])
  const [pendingApproval, setPendingApproval] = useState<AgentApproval | null>(null)
  const [busy, setBusy] = useState(false)
  const [panelView, setPanelView] = useState<PanelView>('chat')
  const [threadsLoaded, setThreadsLoaded] = useState(false)
  const profile = profiles.find((item) => item.is_default) ?? profiles[0] ?? null
  const loadProfiles = useCallback(() => {
    void listProfilesWithSecrets().then(setProfiles).catch(() => setProfiles([]))
  }, [])
  const loadThreads = useCallback(() => {
    setThreadsLoaded(false)
    void listThreads().then((next) => {
      setThreads(next)
      if (!threadId) return
      const active = next.find((item) => item.thread_id === threadId)
      if (active) setAgentThread(active.thread_id, active.title)
      else clearAgentThread()
    }).catch(() => setThreads([])).finally(() => setThreadsLoaded(true))
  }, [clearAgentThread, setAgentThread, threadId])

  useEffect(() => {
    if (!open) return
    loadProfiles()
    loadThreads()
  }, [loadProfiles, loadThreads, open])

  return {
    busy, loadThreads, messages, panelView, pendingApproval, profile, setBusy,
    setMessages, setPanelView, setPendingApproval, setToolEvents, threads,
    threadsLoaded, toolEvents,
  }
}

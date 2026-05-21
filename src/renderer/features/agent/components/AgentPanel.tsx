import { useCallback, useEffect, useRef, useState } from 'react'
import {
  approveAction, cancelChat, deleteThread, listProfilesWithSecrets, listThreads,
  rejectAction, startChat, subscribeToEvents,
} from '../api'
import { refreshProjectBrowserForToolEvent } from '../agentProjectRefresh'
import { useAgentAutoApproveStore } from '../agentAutoApproveStore'
import { isApprovalPlaceholder } from '../approvalPlaceholder'
import { buildAtomicUiStateSnapshot } from '../context/buildAtomicUiStateSnapshot'
import { dispatchAgentUiAction } from '../dispatchUiAction'
import { providerNeedsSecret } from '../providerAuth'
import { toolUiAction } from '../toolUiAction'
import type { AgentApproval, AgentEvent, AgentProfile, AgentThreadSummary, AgentUiAction, UiMessage } from '../types'
import { useAppStore } from '../../../shared/stores/appStore'
import { AgentComposer } from './AgentComposer'
import { AgentHeader } from './AgentHeader'
import { AgentMessages } from './AgentMessages'
import { AgentThreadList } from './AgentThreadList'

function msgId() {
  return Math.random().toString(36).slice(2)
}

type PanelView = 'chat' | 'threads'

export function AgentPanel() {
  const open = useAppStore((s) => s.agentPanelOpen)
  const setOpen = useAppStore((s) => s.setAgentPanelOpen)
  const threadId = useAppStore((s) => s.agentThreadId)
  const threadTitle = useAppStore((s) => s.agentThreadTitle)
  const setAgentThread = useAppStore((s) => s.setAgentThread)
  const clearAgentThread = useAppStore((s) => s.clearAgentThread)

  const [profiles, setProfiles] = useState<AgentProfile[]>([])
  const [threads, setThreads] = useState<AgentThreadSummary[]>([])
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [toolEvents, setToolEvents] = useState<AgentEvent[]>([])
  const [pendingApproval, setPendingApproval] = useState<AgentApproval | null>(null)
  const [busy, setBusy] = useState(false)
  const [panelView, setPanelView] = useState<PanelView>('chat')
  const [threadsLoaded, setThreadsLoaded] = useState(false)

  const unsubRef = useRef<(() => void) | null>(null)
  const eventCountRef = useRef(0)
  const busyRef = useRef(false)

  const profile = profiles.find((p) => p.is_default) ?? profiles[0] ?? null

  const loadProfiles = useCallback(() => {
    void listProfilesWithSecrets().then(setProfiles).catch(() => setProfiles([]))
  }, [])

  const loadThreads = useCallback(() => {
    setThreadsLoaded(false)
    void listThreads().then((next) => {
      setThreads(next)
      if (!threadId) return
      const activeThread = next.find((item) => item.thread_id === threadId)
      if (activeThread) setAgentThread(activeThread.thread_id, activeThread.title)
      else clearAgentThread()
    }).catch(() => setThreads([])).finally(() => setThreadsLoaded(true))
  }, [clearAgentThread, setAgentThread, threadId])

  useEffect(() => {
    if (open) {
      loadProfiles()
      loadThreads()
    }
  }, [open, loadProfiles, loadThreads])

  useEffect(() => () => { unsubRef.current?.() }, [])

  // ── Event handler ───────────────────────────────────────────────────────────
  const handleEvent = useCallback((event: AgentEvent) => {
    eventCountRef.current += 1
    const { kind, payload } = event

    if (kind === 'user') {
      setMessages((prev) => [
        ...prev,
        { id: msgId(), role: 'user', content: String(payload.content ?? '') },
      ])
    } else if (kind === 'assistant') {
      const content = String(payload.content ?? '')
      if (content) {
        if (useAgentAutoApproveStore.getState().agentAutoApprove && isApprovalPlaceholder(content)) {
          return
        }
        setMessages((prev) => [
          ...prev,
          { id: msgId(), role: 'assistant', content, toolCalls: payload.tool_calls as unknown[] },
        ])
      }
    } else if (kind === 'tool') {
      setToolEvents((prev) => [...prev, event])
      const status = String(payload.status ?? '')
      const callId = String(payload.tool_call_id ?? '')
      if (['completed', 'rejected', 'error'].includes(status)) {
        setPendingApproval((prev) => prev?.approval_id === callId ? null : prev)
      }
      refreshProjectBrowserForToolEvent(event)
      const action = toolUiAction(event)
      if (action) void dispatchAgentUiAction(action)
    } else if (kind === 'checkpoint') {
      const count = payload.count as number
      const tools = payload.tools as Array<{ tool: string }> | undefined
      const summary = tools && tools.length > 0 ? `Completed ${count} step${count > 1 ? 's' : ''}: ${tools.map((t) => t.tool).join(', ')}` : ''
      if (summary) {
        setMessages((prev) => [...prev, { id: msgId(), role: 'checkpoint', content: summary }])
      }
    } else if (kind === 'ui_action') {
      void dispatchAgentUiAction(payload as unknown as AgentUiAction)
    } else if (kind === 'approval_required') {
      setPendingApproval(payload as unknown as AgentApproval)
    } else if (kind === 'error') {
      setMessages((prev) => [
        ...prev,
        { id: msgId(), role: 'error', content: String(payload.message ?? 'Unknown error') },
      ])
      busyRef.current = false
      setBusy(false)
    } else if (kind === 'cancelled') {
      setMessages((prev) => [
        ...prev,
        { id: msgId(), role: 'error', content: 'Cancelled.' },
      ])
      busyRef.current = false
      setBusy(false)
    } else if (kind === 'done') {
      setPendingApproval(null)
      // Only close subscription and clear busy for live turns.
      // During replay (onOpenThread, busy=false) we let the SSE stream close
      // naturally so all historical turns are fully replayed and eventCountRef
      // reaches the correct total before the next send.
      if (busyRef.current) {
        busyRef.current = false
        setBusy(false)
        unsubRef.current?.()
        unsubRef.current = null
        loadThreads()
      }
    }
  }, [loadThreads])

  useEffect(() => {
    if (!open || !threadId || !threadsLoaded || unsubRef.current || busyRef.current) return
    if (messages.length > 0 || toolEvents.length > 0 || eventCountRef.current > 0) return
    unsubRef.current = subscribeToEvents(threadId, handleEvent, 0)
  }, [handleEvent, messages.length, open, threadId, threadsLoaded, toolEvents.length])

  // Re-establish a dropped SSE connection when the screen unlocks or the OS
  // wakes from sleep. Covers two paths:
  //   1. Page-visibility API  – fires when the renderer regains focus.
  //   2. powerMonitor IPC     – fires on OS-level resume / screen-unlock.
  // Both only act when we're mid-turn (busyRef) and the subscription was torn down.
  useEffect(() => {
    const reconnect = () => {
      if (!threadId || !busyRef.current || unsubRef.current) return
      unsubRef.current = subscribeToEvents(threadId, handleEvent, eventCountRef.current)
    }
    document.addEventListener('visibilitychange', reconnect)
    const unsub = window.electronAPI?.onSystemResume?.(reconnect) ?? (() => undefined)
    return () => {
      document.removeEventListener('visibilitychange', reconnect)
      unsub()
    }
  }, [threadId, handleEvent])

  // ── Send message ────────────────────────────────────────────────────────────
  const onSend = async (message: string) => {
    if (!profile || busy) return
    if (providerNeedsSecret(profile.provider_kind) && !profile.has_secret) {
      setMessages((prev) => [
        ...prev,
        { id: msgId(), role: 'error', content: 'No API key is saved for the default provider. Open Settings → Model Providers, add the key, and update the profile.' },
      ])
      return
    }
    if (!profile.model) {
      setMessages((prev) => [
        ...prev,
        { id: msgId(), role: 'error', content: 'No model is saved for the default provider. Open Settings → Model Providers, load or enter a model, then update the profile.' },
      ])
      return
    }
    busyRef.current = true
    setBusy(true)
    setPendingApproval(null)
    setPanelView('chat')

    try {
      const snapshot = buildAtomicUiStateSnapshot()
      const { thread_id } = await startChat(profile.id, message, threadId ?? undefined, snapshot)
      const since = thread_id === threadId ? eventCountRef.current : 0
      setAgentThread(thread_id, thread_id === threadId ? threadTitle : '')
      unsubRef.current?.()
      unsubRef.current = subscribeToEvents(thread_id, handleEvent, since)
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: msgId(), role: 'error', content: err instanceof Error ? err.message : 'Failed to start chat' },
      ])
      busyRef.current = false
      setBusy(false)
    }
  }

  // ── Approvals ───────────────────────────────────────────────────────────────
  const onApprove = async () => {
    if (!pendingApproval) return
    const id = pendingApproval.approval_id
    setPendingApproval(null)
    await approveAction(id)
  }

  const onReject = async () => {
    if (!pendingApproval) return
    const id = pendingApproval.approval_id
    setPendingApproval(null)
    await rejectAction(id)
  }

  // ── Cancel ──────────────────────────────────────────────────────────────────
  const onCancel = () => {
    unsubRef.current?.()
    unsubRef.current = null
    if (threadId) void cancelChat(threadId).catch(() => undefined)
    busyRef.current = false
    setBusy(false)
    setPendingApproval(null)
  }

  // ── New thread ──────────────────────────────────────────────────────────────
  const onNewThread = () => {
    unsubRef.current?.()
    unsubRef.current = null
    eventCountRef.current = 0
    clearAgentThread()
    setMessages([])
    setToolEvents([])
    setPendingApproval(null)
    busyRef.current = false
    setBusy(false)
    setPanelView('chat')
  }

  // ── Open existing thread ────────────────────────────────────────────────────
  const onOpenThread = (summary: AgentThreadSummary) => {
    onNewThread()
    setAgentThread(summary.thread_id, summary.title)
    // Rehydrate messages from SSE since=0 — events are persisted
    busyRef.current = false
    setBusy(false)
    setPanelView('chat')
    const unsub = subscribeToEvents(summary.thread_id, handleEvent, 0)
    unsubRef.current = unsub
  }

  const onDeleteThread = async (tid: string) => {
    await deleteThread(tid).catch(() => undefined)
    if (tid === threadId) onNewThread()
    loadThreads()
  }

  if (!open) return null

  return (
    <div className="flex h-full min-h-0 flex-col bg-base">
      <AgentHeader
        profile={profile}
        threadTitle={threadTitle || (threadId ? 'Untitled thread' : undefined)}
        onClose={() => setOpen(false)}
        onNewThread={onNewThread}
        onShowThreads={() => setPanelView((v) => v === 'threads' ? 'chat' : 'threads')}
        threadCount={threads.length}
      />

      {panelView === 'threads' ? (
        <AgentThreadList
          threads={threads}
          activeThreadId={threadId}
          onOpen={onOpenThread}
          onDelete={onDeleteThread}
        />
      ) : !profile ? (
        <AgentEmptyNoProfile />
      ) : (
        <AgentMessages
          messages={messages}
          toolEvents={toolEvents}
          pendingApproval={pendingApproval}
          busy={busy}
          onApprove={() => void onApprove()}
          onReject={() => void onReject()}
        />
      )}

      <AgentComposer
        disabled={!profile || busy}
        busy={busy}
        onSend={onSend}
        onCancel={onCancel}
      />
    </div>
  )
}

function AgentEmptyNoProfile() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
      <div className="text-2xl">✦</div>
      <div className="text-sm font-medium text-white">No provider configured</div>
      <div className="text-xs text-text-muted">
        Go to Settings → Model Providers to add an Anthropic, OpenRouter, or Ollama profile, then come back.
      </div>
    </div>
  )
}

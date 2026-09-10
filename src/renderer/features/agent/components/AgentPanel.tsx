import { useRef } from 'react'
import { useAppStore } from '../../../shared/stores/appStore'
import { AgentComposer } from './AgentComposer'
import { AgentEmptyNoProfile } from './AgentEmptyNoProfile'
import { AgentHeader } from './AgentHeader'
import { AgentMessages } from './AgentMessages'
import { AgentThreadList } from './AgentThreadList'
import { useAgentPanelEvents } from './useAgentPanelEvents'
import { useAgentPanelSend } from './useAgentPanelSend'
import { useAgentPanelState } from './useAgentPanelState'
import { useAgentThreadActions } from './useAgentThreadActions'

export function AgentPanel() {
  const open = useAppStore((s) => s.agentPanelOpen)
  const setOpen = useAppStore((s) => s.setAgentPanelOpen)
  const threadId = useAppStore((s) => s.agentThreadId)
  const threadTitle = useAppStore((s) => s.agentThreadTitle)
  const setAgentThread = useAppStore((s) => s.setAgentThread)
  const clearAgentThread = useAppStore((s) => s.clearAgentThread)
  const state = useAgentPanelState({ open, threadId, setAgentThread, clearAgentThread })
  const unsubRef = useRef<(() => void) | null>(null)
  const eventCountRef = useRef(0)
  const busyRef = useRef(false)

  const handleEvent = useAgentPanelEvents({
    open, threadId, busyRef, unsubRef, eventCountRef, ...state,
  })
  const onSend = useAgentPanelSend({
    profile: state.profile, busy: state.busy, threadId, threadTitle, setAgentThread,
    busyRef, unsubRef, eventCountRef, handleEvent, setBusy: state.setBusy,
    setMessages: state.setMessages, setPendingApproval: state.setPendingApproval,
    setPanelView: state.setPanelView,
  })
  const actions = useAgentThreadActions({
    threadId, setAgentThread, clearAgentThread, handleEvent, busyRef, unsubRef,
    eventCountRef, loadThreads: state.loadThreads, setBusy: state.setBusy,
    setMessages: state.setMessages, setToolEvents: state.setToolEvents,
    setPendingApproval: state.setPendingApproval, setPanelView: state.setPanelView,
    pendingApproval: state.pendingApproval,
  })

  if (!open) return null
  return (
    <div className="flex h-full min-h-0 flex-col bg-base">
      <AgentHeader
        profile={state.profile}
        threadTitle={threadTitle || (threadId ? 'Untitled thread' : undefined)}
        onClose={() => setOpen(false)}
        onNewThread={actions.onNewThread}
        onShowThreads={() => state.setPanelView((v) => v === 'threads' ? 'chat' : 'threads')}
        threadCount={state.threads.length}
      />
      {state.panelView === 'threads' ? <AgentThreadList threads={state.threads} activeThreadId={threadId} onOpen={actions.onOpenThread} onDelete={actions.onDeleteThread} /> : !state.profile ? <AgentEmptyNoProfile /> : <AgentMessages messages={state.messages} toolEvents={state.toolEvents} pendingApproval={state.pendingApproval} busy={state.busy} onApprove={() => void actions.onApprove()} onReject={() => void actions.onReject()} />}
      <AgentComposer disabled={!state.profile || state.busy} busy={state.busy} onSend={onSend} onCancel={actions.onCancel} />
    </div>
  )
}

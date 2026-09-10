import { useEffect, useRef } from 'react'
import { useAgentAutoApproveStore } from '../agentAutoApproveStore'
import type { AgentApproval, AgentEvent, UiMessage } from '../types'
import { AgentApprovalCard } from './AgentApprovalCard'
import { AgentEmptyState } from './AgentEmptyState'
import { AgentMessageBubble } from './AgentMessageBubble'
import { AgentToolActivity } from './AgentToolActivity'

interface Props {
  messages: UiMessage[]
  toolEvents: AgentEvent[]
  pendingApproval: AgentApproval | null
  busy: boolean
  onApprove: () => void
  onReject: () => void
}

export function AgentMessages(props: Props) {
  const { messages, toolEvents, pendingApproval, busy, onApprove, onReject } = props
  const bottomRef = useRef<HTMLDivElement>(null)
  const autoApprove = useAgentAutoApproveStore((s) => s.agentAutoApprove)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, toolEvents, pendingApproval])

  useEffect(() => {
    if (pendingApproval && autoApprove && busy) onApprove()
  }, [autoApprove, busy, onApprove, pendingApproval])

  if (messages.length === 0 && toolEvents.length === 0 && !busy && !pendingApproval) {
    return <AgentEmptyState />
  }

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      {messages.filter(showMessage).map((message) => (
        message.role === 'checkpoint'
          ? <Checkpoint key={message.id} content={message.content} />
          : <AgentMessageBubble key={message.id} message={message} />
      ))}
      <AgentToolActivity toolEvents={toolEvents} />
      {pendingApproval && !autoApprove && (
        <AgentApprovalCard approval={pendingApproval} onApprove={onApprove} onReject={onReject} />
      )}
      {busy && !pendingApproval && (
        <div className="flex items-center gap-2 px-1 text-sm text-text-muted">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-agent" />
          Thinking...
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  )
}

function showMessage(message: UiMessage) {
  if (message.role !== 'assistant') return true
  return (message.toolCalls?.length ?? 0) === 0
}

function Checkpoint({ content }: { content: string }) {
  return (
    <div className="flex items-center gap-2 px-2 py-1 text-[11px] text-amber-400/70">
      <span>✓</span>
      <span>{content}</span>
    </div>
  )
}

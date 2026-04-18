import type { AgentThread } from '../types'

interface Props {
  thread: AgentThread | null
}

function label(event: AgentThread['events'][number]) {
  const name = String(event.payload.name || event.kind)
  const status = event.payload.status ? ` · ${String(event.payload.status)}` : ''
  const runId = event.payload.run_id ? ` · ${String(event.payload.run_id).slice(0, 8)}` : ''
  return `${name}${status}${runId}`
}

export function AgentMessages({ thread }: Props) {
  if (!thread) return <div className="px-4 py-6 text-sm text-[#64748B]">Ask a question to start a thread.</div>
  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      {thread.messages.map((message, index) => (
        <div key={`${message.role}-${index}`} className="rounded-[6px] border border-[#30363D] bg-[#11161F] p-3">
          <div className="mb-1 text-[11px] uppercase tracking-wide text-[#64748B]">{message.role}</div>
          <div className="whitespace-pre-wrap text-sm text-[#F0F4F8]">{message.content || ' '}</div>
        </div>
      ))}
      {thread.events.length > 0 && (
        <div className="rounded-[6px] border border-[#30363D] bg-[#11161F] p-3">
          <div className="mb-2 text-[11px] uppercase tracking-wide text-[#64748B]">Tool Timeline</div>
          <div className="space-y-2 text-xs text-[#CBD5E1]">{thread.events.map((event, index) => <div key={`${event.kind}-${index}`}>{label(event)}</div>)}</div>
        </div>
      )}
    </div>
  )
}

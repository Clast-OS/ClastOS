import type { AgentThreadSummary } from '../types'

interface Props {
  threads: AgentThreadSummary[]
  activeThreadId: string | null
  onOpen: (thread: AgentThreadSummary) => void
  onDelete: (threadId: string) => void
}

function timeAgo(ts: number): string {
  const diffMs = Date.now() - ts * 1000
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export function AgentThreadList({ threads, activeThreadId, onOpen, onDelete }: Props) {
  if (threads.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
        <div className="text-sm text-text-muted">No previous threads.</div>
        <div className="text-xs text-text-disabled">Start a conversation to see it here.</div>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto py-2">
      {threads.map((t) => {
        const isActive = t.thread_id === activeThreadId
        return (
          <div
            key={t.thread_id}
            className={`group flex cursor-pointer items-start justify-between gap-2 px-4 py-2.5 hover:bg-[#1A2030] ${isActive ? 'bg-[#1A2030]' : ''}`}
            onClick={() => onOpen(t)}
          >
            <div className="min-w-0 flex-1">
              <div className={`truncate text-sm ${isActive ? 'font-medium text-white' : 'text-text-primary'}`}>
                {t.title || 'Untitled thread'}
              </div>
              <div className="mt-0.5 text-[11px] text-text-disabled">{timeAgo(t.created_at)}</div>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(t.thread_id) }}
              className="mt-0.5 hidden shrink-0 rounded p-0.5 text-text-disabled hover:text-red-400 group-hover:block"
              title="Delete thread"
            >
              ✕
            </button>
          </div>
        )
      })}
    </div>
  )
}

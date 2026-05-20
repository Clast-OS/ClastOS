interface Props {
  threadCount?: number
  onClose: () => void
  onNewThread: () => void
  onShowThreads: () => void
}

export function AgentHeaderActions({ threadCount, onClose, onNewThread, onShowThreads }: Props) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button
        onClick={onShowThreads}
        title="Thread history"
        className="relative rounded-[6px] px-2 py-1 text-xs text-text-muted hover:bg-elevated hover:text-text-primary"
      >
        ☰
        {typeof threadCount === 'number' && threadCount > 0 && <ThreadCount count={threadCount} />}
      </button>
      <button
        onClick={onNewThread}
        title="New thread"
        className="rounded-[6px] px-2 py-1 text-xs text-text-muted hover:bg-elevated hover:text-text-primary"
      >
        ✎
      </button>
      <button
        onClick={onClose}
        className="rounded-[6px] px-2 py-1 text-xs text-text-muted hover:bg-elevated hover:text-text-primary"
      >
        ✕
      </button>
    </div>
  )
}

function ThreadCount({ count }: { count: number }) {
  return (
    <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-agent text-[9px] font-bold text-white">
      {count > 9 ? '9+' : count}
    </span>
  )
}

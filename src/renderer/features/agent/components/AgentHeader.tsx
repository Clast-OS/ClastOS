import type { AgentProfile } from '../types'

interface Props {
  profile: AgentProfile | null
  threadTitle?: string
  threadCount?: number
  onClose: () => void
  onNewThread: () => void
  onShowThreads: () => void
}

function ProviderDot({ profile }: { profile: AgentProfile }) {
  const hasKey = profile.has_secret
  return (
    <span
      title={hasKey ? 'API key configured' : 'No API key — add one in Settings'}
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
        hasKey ? 'bg-emerald-400' : 'bg-amber-400'
      }`}
    />
  )
}

export function AgentHeader({
  profile,
  threadTitle,
  threadCount,
  onClose,
  onNewThread,
  onShowThreads,
}: Props) {
  const subtitle = profile
    ? `${profile.name} · ${profile.model || 'no model'}`
    : 'No provider configured'

  return (
    <div className="flex items-center justify-between gap-2 border-b border-borderColor px-4 py-3">
      {/* Left: identity */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-white">ClastOS Agent</span>
          {profile && <ProviderDot profile={profile} />}
        </div>
        <div className="truncate text-xs text-text-muted">
          {threadTitle ?? subtitle}
        </div>
      </div>

      {/* Right: action buttons */}
      <div className="flex shrink-0 items-center gap-1">
        {/* Thread history */}
        <button
          onClick={onShowThreads}
          title="Thread history"
          className="relative rounded-[6px] px-2 py-1 text-xs text-text-muted hover:bg-elevated hover:text-text-primary"
        >
          ☰
          {typeof threadCount === 'number' && threadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-agent text-[9px] font-bold text-white">
              {threadCount > 9 ? '9+' : threadCount}
            </span>
          )}
        </button>

        {/* New thread */}
        <button
          onClick={onNewThread}
          title="New thread"
          className="rounded-[6px] px-2 py-1 text-xs text-text-muted hover:bg-elevated hover:text-text-primary"
        >
          ✎
        </button>

        {/* Close */}
        <button
          onClick={onClose}
          className="rounded-[6px] px-2 py-1 text-xs text-text-muted hover:bg-elevated hover:text-text-primary"
        >
          ✕
        </button>
      </div>
    </div>
  )
}

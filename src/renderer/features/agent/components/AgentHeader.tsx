import type { AgentProfile } from '../types'
import { AgentAutoApproveToggle } from './AgentAutoApproveToggle'
import { AgentHeaderActions } from './AgentHeaderActions'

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
      title={hasKey ? 'API key configured' : 'No API key - add one in Settings'}
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${hasKey ? 'bg-emerald-400' : 'bg-amber-400'}`}
    />
  )
}

export function AgentHeader({ profile, threadCount, onClose, onNewThread, onShowThreads }: Props) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-borderColor px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-white">ClastOS Agent</span>
          {profile && <ProviderDot profile={profile} />}
          <AgentAutoApproveToggle />
        </div>
      </div>
      <AgentHeaderActions
        threadCount={threadCount}
        onClose={onClose}
        onNewThread={onNewThread}
        onShowThreads={onShowThreads}
      />
    </div>
  )
}

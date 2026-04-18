import type { AgentProfile } from '../types'

interface Props {
  profile: AgentProfile | null
  onClose: () => void
}

export function AgentHeader({ profile, onClose }: Props) {
  return (
    <div className="flex items-center justify-between border-b border-[#30363D] px-4 py-3">
      <div>
        <div className="text-sm font-semibold text-white">ClastOS Agent</div>
        <div className="text-xs text-[#94A3B8]">
          {profile ? `${profile.name} · ${profile.model || 'No model selected'}` : 'No active profile'}
        </div>
      </div>
      <button className="rounded-[6px] px-2 py-1 text-xs text-[#CBD5E1] hover:bg-[#1E2530]" onClick={onClose}>Close</button>
    </div>
  )
}

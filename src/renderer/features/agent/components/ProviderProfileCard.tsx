import type { AgentProfile } from '../types'

interface Props {
  profile: AgentProfile
  onDelete: (profile: AgentProfile) => void
  onEdit: (profile: AgentProfile) => void
  onSetDefault: (profile: AgentProfile) => void
  onTest: (profile: AgentProfile) => void
}

export function ProviderProfileCard({ profile, onDelete, onEdit, onSetDefault, onTest }: Props) {
  return (
    <div className="rounded-[6px] border border-borderColor bg-[#11161F] p-4">
      <div className="flex items-center justify-between">
        <div><div className="text-sm font-medium text-white">{profile.name}</div><div className="text-xs text-text-secondary">{profile.provider_kind} · {profile.model || 'No model'}</div></div>
        <div className="text-[11px] text-text-primary">{profile.stability}</div>
      </div>
      <div className="mt-2 text-[11px] text-text-muted">{profile.has_secret ? 'Credentials saved' : 'No credentials saved'}{profile.provider_kind === 'llama_cpp' && profile.auto_start ? ' · Auto-start on' : ''}</div>
      <div className="mt-3 flex gap-2 text-xs">
        <button className="rounded-[6px] bg-elevated px-2 py-1 text-white" onClick={() => onEdit(profile)}>Edit</button>
        <button className="rounded-[6px] bg-elevated px-2 py-1 text-white" onClick={() => onSetDefault(profile)}>{profile.is_default ? 'Default' : 'Set Default'}</button>
        <button className="rounded-[6px] bg-elevated px-2 py-1 text-white" onClick={() => onTest(profile)}>Test</button>
        <button className="rounded-[6px] bg-elevated px-2 py-1 text-white" onClick={() => onDelete(profile)}>Delete</button>
      </div>
    </div>
  )
}

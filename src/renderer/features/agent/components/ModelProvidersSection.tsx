import { useEffect, useState } from 'react'
import { connectProfile, deleteProfile, listProfiles, patchProfile, saveProfile } from '../api'
import type { AgentProfile } from '../types'
import { ProviderProfileForm } from './ProviderProfileForm'

export function ModelProvidersSection() {
  const [profiles, setProfiles] = useState<AgentProfile[]>([])
  const [message, setMessage] = useState('')
  const reload = () => void listProfiles().then(setProfiles).catch(() => setProfiles([]))
  useEffect(reload, [])
  const onSave = async (body: Record<string, unknown>) => { await saveProfile(body); reload() }
  const setDefault = async (profile: AgentProfile) => { await patchProfile(profile.id, { is_default: true }); reload() }
  const testProfile = async (profile: AgentProfile) => { const result = await connectProfile(profile.id); setMessage(result.status === 'connected' ? 'Connection successful' : result.message || 'Connection failed') }
  return (
    <section className="space-y-6">
      <div className="flex items-center gap-3 border-b border-[#30363D] pb-3"><span className="text-xl text-[#8B5CF6]">✦</span><h2 className="text-lg font-semibold text-white font-inter">Model Providers</h2></div>
      <ProviderProfileForm onSave={onSave} />
      <div className="space-y-3">{profiles.map((profile) => (
        <div key={profile.id} className="rounded-[6px] border border-[#30363D] bg-[#11161F] p-4">
          <div className="flex items-center justify-between"><div><div className="text-sm font-medium text-white">{profile.name}</div><div className="text-xs text-[#94A3B8]">{profile.provider_kind} · {profile.model || 'No model'}</div></div><div className="text-[11px] text-[#CBD5E1]">{profile.stability}</div></div>
          <div className="mt-3 flex gap-2 text-xs"><button className="rounded-[6px] bg-[#1E2530] px-2 py-1 text-white" onClick={() => void setDefault(profile)}>{profile.is_default ? 'Default' : 'Set Default'}</button><button className="rounded-[6px] bg-[#1E2530] px-2 py-1 text-white" onClick={() => void testProfile(profile)}>Test</button><button className="rounded-[6px] bg-[#1E2530] px-2 py-1 text-white" onClick={() => void deleteProfile(profile.id).then(reload)}>Delete</button></div>
        </div>
      ))}</div>
      {message ? <div className="text-sm text-[#94A3B8]">{message}</div> : null}
    </section>
  )
}

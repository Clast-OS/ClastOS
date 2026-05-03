import { useEffect, useState } from 'react'
import { connectProfile, deleteProfile, deleteSecret, listProfilesWithSecrets, listProviders, patchProfile, saveProfile } from '../api'
import { providerNeedsSecret } from '../providerAuth'
import type { AgentProfile, AgentProvider } from '../types'
import { ProviderProfileForm } from './ProviderProfileForm'
import { ProviderProfileCard } from './ProviderProfileCard'

export function ModelProvidersSection() {
  const [providers, setProviders] = useState<AgentProvider[]>([])
  const [profiles, setProfiles] = useState<AgentProfile[]>([])
  const [editing, setEditing] = useState<AgentProfile | null>(null)
  const [message, setMessage] = useState('')
  const reloadProfiles = () => void listProfilesWithSecrets().then(setProfiles).catch(() => setProfiles([]))
  useEffect(() => { reloadProfiles(); void listProviders().then(setProviders).catch(() => setProviders([])) }, [])
  const onSave = async (body: Record<string, unknown>, profileId?: string) => {
    const saved = profileId ? await patchProfile(profileId, body) : await saveProfile(body)
    setEditing(saved)
    setMessage(profileId ? 'Profile updated.' : 'Profile saved. Load models when you are ready.')
    reloadProfiles()
    return saved
  }
  const setDefault = async (profile: AgentProfile) => { await patchProfile(profile.id, { is_default: true }); setMessage(`${profile.name} is now the default provider.`); reloadProfiles() }
  const testProfile = async (profile: AgentProfile) => {
    if (providerNeedsSecret(profile.provider_kind) && !profile.has_secret) return setMessage('Save an API key for this provider before testing chat.')
    const result = await connectProfile(profile.id)
    setMessage(result.status === 'connected' ? result.message || `Connection successful (${result.model_count || 0} models).` : result.message || 'Connection failed')
  }
  const onDelete = async (profile: AgentProfile) => { await deleteSecret(profile.id).catch(() => undefined); await deleteProfile(profile.id); if (editing?.id === profile.id) setEditing(null); setMessage(`${profile.name} deleted.`); reloadProfiles() }
  return (
    <section className="space-y-6">
      <div className="flex items-center gap-3 border-b border-borderColor pb-3"><span className="text-xl text-agent">✦</span><h2 className="text-lg font-semibold text-white font-inter">Model Providers</h2></div>
      <ProviderProfileForm onCancel={() => setEditing(null)} onSave={onSave} profile={editing} providers={providers} />
      <div className="space-y-3">{profiles.map((profile) => <ProviderProfileCard key={profile.id} profile={profile} onDelete={(item) => void onDelete(item)} onEdit={setEditing} onSetDefault={(item) => void setDefault(item)} onTest={(item) => void testProfile(item)} />)}</div>
      {message ? <div className="text-sm text-text-secondary">{message}</div> : null}
    </section>
  )
}

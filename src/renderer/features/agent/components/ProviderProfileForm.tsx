import { useEffect, useState } from 'react'
import { listModels } from '../api'
import type { AgentModel, AgentProfile, AgentProvider } from '../types'
import { ProviderModelPicker } from './ProviderModelPicker'

interface Props {
  onCancel: () => void
  onSave: (body: Record<string, unknown>, profileId?: string) => Promise<void>
  profile?: AgentProfile | null
  providers: AgentProvider[]
}

export function ProviderProfileForm({ onCancel, onSave, profile, providers }: Props) {
  const [name, setName] = useState(profile?.name || '')
  const [provider, setProvider] = useState(profile?.provider_kind || 'openrouter')
  const [baseUrl, setBaseUrl] = useState(profile?.base_url || '')
  const [model, setModel] = useState(profile?.model || '')
  const [apiKey, setApiKey] = useState('')
  const [models, setModels] = useState<AgentModel[]>([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const meta = providers.find((item) => item.kind === provider)
  useEffect(() => { setName(profile?.name || ''); setProvider(profile?.provider_kind || 'openrouter'); setBaseUrl(profile?.base_url || ''); setModel(profile?.model || ''); setApiKey(''); setModels([]); setStatus('') }, [profile])
  const changeProvider = (value: string) => { const next = providers.find((item) => item.kind === value); setProvider(value); setBaseUrl((current) => current || next?.base_url || '') }
  const loadProviderModels = async () => {
    if (!profile?.id) return setStatus('Save this profile first, then load available models.')
    setLoading(true)
    try { const next = await listModels(profile.id); setModels(next); setStatus(next.length === 0 ? 'No models returned for this profile.' : 'Models loaded.'); if (!model && next[0]) setModel(next[0].id) } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not load models.') } finally { setLoading(false) }
  }
  const submit = async () => {
    const body: Record<string, unknown> = { name, provider_kind: provider, base_url: baseUrl, model, stability: meta?.stability || 'Experimental', auth_mode: 'api_key' }
    if (apiKey.trim()) body.api_key = apiKey.trim()
    await onSave(body, profile?.id)
  }
  return (
    <div className="space-y-3 rounded-[6px] border border-[#30363D] bg-[#11161F] p-4">
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Profile name" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <select value={provider} onChange={(event) => changeProvider(event.target.value)} className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none">
        {providers.map((item) => <option key={item.kind} value={item.kind}>{item.label} · {item.stability}</option>)}
      </select>
      <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="Base URL" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <ProviderModelPicker disabled={!profile?.id} loading={loading} models={models} value={model} onChange={setModel} onLoad={() => void loadProviderModels()} />
      <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="API key (optional)" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <div className="text-[11px] text-[#64748B]">{meta?.supports_oauth ? 'OAuth is provider-capable, but this build still uses API-key auth only.' : 'API-key auth only in this build.'}</div>
      {status ? <div className="text-xs text-[#94A3B8]">{status}</div> : null}
      <div className="flex justify-end gap-2">
        {profile ? <button onClick={onCancel} className="rounded-[6px] bg-[#1E2530] px-3 py-2 text-sm text-white">Cancel</button> : null}
        <button onClick={() => void submit()} className="rounded-[6px] bg-[#3B82F6] px-3 py-2 text-sm text-white">{profile ? 'Update Profile' : 'Save Profile'}</button>
      </div>
    </div>
  )
}

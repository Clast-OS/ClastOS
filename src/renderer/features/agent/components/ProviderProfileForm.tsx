import { useEffect, useState } from 'react'
import { listModels, saveSecret } from '../api'
import type { AgentModel, AgentProfile, AgentProvider } from '../types'
import { ProviderModelPicker } from './ProviderModelPicker'

interface Props {
  onCancel: () => void
  onSave: (body: Record<string, unknown>, profileId?: string) => Promise<unknown>
  profile?: AgentProfile | null
  providers: AgentProvider[]
}

const providerDefaultModel = (providerKind: string) =>
  providerKind === 'qwen_model_studio' ? 'qwen-plus' : ''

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
  const changeProvider = (value: string) => {
    const next = providers.find((item) => item.kind === value)
    setProvider(value)
    setBaseUrl(next?.base_url || '')
    setModel(providerDefaultModel(value))
    setModels([])
    setStatus('')
  }
  const body = (nextModel = model): Record<string, unknown> => ({
    name, provider_kind: provider, base_url: baseUrl, model: nextModel,
    stability: meta?.stability || 'Experimental', auth_mode: 'api_key',
  })
  const persistDraft = async (nextModel = model) => {
    const saved = await onSave(body(nextModel), profile?.id)
    const savedId = (saved as { id?: string } | undefined)?.id ?? profile?.id
    if (apiKey.trim() && savedId) {
      await saveSecret(savedId, apiKey.trim())
    }
    return { saved, savedId }
  }
  const submit = async () => {
    // api_key is stored in Electron secure storage only — never sent to backend profile JSON
    await persistDraft()
  }
  const loadAndPersistModels = async () => {
    setLoading(true)
    try {
      const draftSecret = apiKey.trim() || undefined
      const { saved, savedId } = await persistDraft()
      if (!savedId) return setStatus('Could not save this profile before loading models.')
      const next = await listModels(savedId, draftSecret)
      const picked = model || next[0]?.id || ''
      setModels(next)
      if (picked) setModel(picked)
      if (picked && picked !== ((saved as { model?: string } | undefined)?.model || '')) {
        await onSave(body(picked), savedId)
      }
      setStatus(next.length === 0 ? 'No models returned for this profile.' : picked && !model ? `Models loaded. Saved ${picked} to this profile.` : 'Models loaded.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not load models.')
    } finally {
      setLoading(false)
    }
  }
  const authHint = provider === 'qwen_model_studio'
    ? 'Use an Alibaba Cloud Model Studio API key. Qwen OAuth was discontinued on April 15, 2026.'
    : meta?.supports_oauth
      ? 'OAuth is provider-capable, but this build still uses API-key auth only.'
      : 'API-key auth only in this build.'
  const apiKeyPlaceholder = provider === 'qwen_model_studio' ? 'Model Studio API key' : 'API key (optional)'
  return (
    <div className="space-y-3 rounded-[6px] border border-[#30363D] bg-[#11161F] p-4">
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Profile name" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <select value={provider} onChange={(event) => changeProvider(event.target.value)} className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none">
        {providers.map((item) => <option key={item.kind} value={item.kind}>{item.label} · {item.stability}</option>)}
      </select>
      <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="Base URL" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <ProviderModelPicker loading={loading} models={models} value={model} onChange={setModel} onLoad={() => void loadAndPersistModels()} />
      <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={apiKeyPlaceholder} className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <div className="text-[11px] text-[#64748B]">{authHint}</div>
      {status ? <div className="text-xs text-[#94A3B8]">{status}</div> : null}
      <div className="flex justify-end gap-2">
        {profile ? <button onClick={onCancel} className="rounded-[6px] bg-[#1E2530] px-3 py-2 text-sm text-white">Cancel</button> : null}
        <button onClick={() => void submit()} className="rounded-[6px] bg-[#3B82F6] px-3 py-2 text-sm text-white">{profile ? 'Update Profile' : 'Save Profile'}</button>
      </div>
    </div>
  )
}

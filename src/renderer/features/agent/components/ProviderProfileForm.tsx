import { useState } from 'react'
import type { AgentProfile } from '../types'

interface Props {
  onSave: (body: Record<string, unknown>) => Promise<void>
  profile?: AgentProfile | null
}

export function ProviderProfileForm({ onSave, profile }: Props) {
  const [name, setName] = useState(profile?.name || '')
  const [provider, setProvider] = useState(profile?.provider_kind || 'openrouter')
  const [baseUrl, setBaseUrl] = useState(profile?.base_url || '')
  const [model, setModel] = useState(profile?.model || '')
  const [apiKey, setApiKey] = useState('')
  return (
    <div className="space-y-3 rounded-[6px] border border-[#30363D] bg-[#11161F] p-4">
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Profile name" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <input value={provider} onChange={(event) => setProvider(event.target.value)} placeholder="Provider kind" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="Base URL" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <input value={model} onChange={(event) => setModel(event.target.value)} placeholder="Model" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="API key (optional)" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
      <div className="flex justify-end">
        <button onClick={() => void onSave({ name, provider_kind: provider, base_url: baseUrl, model, api_key: apiKey })} className="rounded-[6px] bg-[#3B82F6] px-3 py-2 text-sm text-white">Save Profile</button>
      </div>
    </div>
  )
}

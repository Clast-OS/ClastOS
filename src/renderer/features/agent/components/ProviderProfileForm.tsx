import { useEffect, useState } from 'react'
import { getLocalServerStatus, listModels, saveSecret, startLocalServer, stopLocalServer } from '../api'
import type { AgentModel, AgentProfile, AgentProvider, LocalServerStatus } from '../types'
import { ProviderModelPicker } from './ProviderModelPicker'

interface Props {
  onCancel: () => void
  onSave: (body: Record<string, unknown>, profileId?: string) => Promise<unknown>
  profile?: AgentProfile | null
  providers: AgentProvider[]
}

interface LlamaFieldsProps {
  autoStart: boolean
  onAutoStart: (value: boolean) => void
  serverBinary: string
  onServerBinary: (value: string) => void
  ggufPath: string
  onGgufPath: (value: string) => void
  mmprojPath: string
  onMmprojPath: (value: string) => void
  ctxSize: string
  onCtxSize: (value: string) => void
  ngl: string
  onNgl: (value: string) => void
  extraArgs: string
  onExtraArgs: (value: string) => void
  serverStatus: LocalServerStatus | null
  canManageServer: boolean
  onStartServer: () => void
  onStopServer: () => void
}

function LlamaAutoStartFields(props: LlamaFieldsProps) {
  return (
    <div className="space-y-2 rounded-[6px] border border-borderColor bg-base px-3 py-3">
      <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
        <input type="checkbox" checked={props.autoStart} onChange={(event) => props.onAutoStart(event.target.checked)} />
        Start local server automatically
      </label>
      {props.autoStart ? (
        <>
          <input value={props.serverBinary} onChange={(event) => props.onServerBinary(event.target.value)} placeholder="llama-server binary path (e.g. /usr/local/bin/llama-server)" className="w-full rounded-[6px] border border-borderColor bg-[#11161F] px-3 py-2 text-sm text-white outline-none" />
          <input value={props.ggufPath} onChange={(event) => props.onGgufPath(event.target.value)} placeholder="GGUF model path (e.g. ~/models/bonsai2-27b.gguf)" className="w-full rounded-[6px] border border-borderColor bg-[#11161F] px-3 py-2 text-sm text-white outline-none" />
          <input value={props.mmprojPath} onChange={(event) => props.onMmprojPath(event.target.value)} placeholder="Vision projector path, mmproj (optional)" className="w-full rounded-[6px] border border-borderColor bg-[#11161F] px-3 py-2 text-sm text-white outline-none" />
          <div className="flex gap-2">
            <input value={props.ctxSize} onChange={(event) => props.onCtxSize(event.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="Context size (blank = default)" className="w-full rounded-[6px] border border-borderColor bg-[#11161F] px-3 py-2 text-sm text-white outline-none" />
            <input value={props.ngl} onChange={(event) => props.onNgl(event.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="GPU layers (blank = auto)" className="w-full rounded-[6px] border border-borderColor bg-[#11161F] px-3 py-2 text-sm text-white outline-none" />
          </div>
          <input value={props.extraArgs} onChange={(event) => props.onExtraArgs(event.target.value)} placeholder="Extra args (optional, e.g. --temp 1.0)" className="w-full rounded-[6px] border border-borderColor bg-[#11161F] px-3 py-2 text-sm text-white outline-none" />
          <div className="text-[11px] text-text-muted">Set once — Load models, Test, and chat will start the server when it is not running. Tool calling (--jinja) is added automatically.</div>
        </>
      ) : null}
      {props.canManageServer ? (
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <button onClick={props.onStartServer} className="rounded-[6px] bg-elevated px-2 py-1 text-white">Start now</button>
          <button onClick={props.onStopServer} className="rounded-[6px] bg-elevated px-2 py-1 text-white">Stop</button>
          {props.serverStatus ? <span>{props.serverStatus.running ? `Running on :${props.serverStatus.port}` : 'Not running'}</span> : null}
        </div>
      ) : null}
    </div>
  )
}

const providerDefaultModel = (providerKind: string) =>
  providerKind === 'qwen_model_studio' ? 'qwen-plus' : ''

export function ProviderProfileForm({ onCancel, onSave, profile, providers }: Props) {
  const [name, setName] = useState(profile?.name || '')
  const [provider, setProvider] = useState(profile?.provider_kind || 'openrouter')
  const [baseUrl, setBaseUrl] = useState(profile?.base_url || '')
  const [model, setModel] = useState(profile?.model || '')
  const [maxTokens, setMaxTokens] = useState(profile?.max_tokens != null ? String(profile.max_tokens) : '')
  const [apiKey, setApiKey] = useState('')
  const [autoStart, setAutoStart] = useState(profile?.auto_start || false)
  const [serverBinary, setServerBinary] = useState(profile?.local_server_binary || '')
  const [ggufPath, setGgufPath] = useState(profile?.local_gguf_path || '')
  const [mmprojPath, setMmprojPath] = useState(profile?.local_mmproj_path || '')
  const [ctxSize, setCtxSize] = useState(profile?.local_ctx_size != null ? String(profile.local_ctx_size) : '')
  const [ngl, setNgl] = useState(profile?.local_ngl != null && profile.local_ngl >= 0 ? String(profile.local_ngl) : '')
  const [extraArgs, setExtraArgs] = useState(profile?.local_extra_args || '')
  const [embeddingBaseUrl, setEmbeddingBaseUrl] = useState(profile?.embedding_base_url || '')
  const [embeddingModel, setEmbeddingModel] = useState(profile?.embedding_model || '')
  const [serverStatus, setServerStatus] = useState<LocalServerStatus | null>(null)
  const [models, setModels] = useState<AgentModel[]>([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const meta = providers.find((item) => item.kind === provider)
  const isLlama = provider === 'llama_cpp'
  useEffect(() => { setName(profile?.name || ''); setProvider(profile?.provider_kind || 'openrouter'); setBaseUrl(profile?.base_url || ''); setModel(profile?.model || ''); setMaxTokens(profile?.max_tokens != null ? String(profile.max_tokens) : ''); setApiKey(''); setAutoStart(profile?.auto_start || false); setServerBinary(profile?.local_server_binary || ''); setGgufPath(profile?.local_gguf_path || ''); setMmprojPath(profile?.local_mmproj_path || ''); setCtxSize(profile?.local_ctx_size != null ? String(profile.local_ctx_size) : ''); setNgl(profile?.local_ngl != null && profile.local_ngl >= 0 ? String(profile.local_ngl) : ''); setExtraArgs(profile?.local_extra_args || ''); setEmbeddingBaseUrl(profile?.embedding_base_url || ''); setEmbeddingModel(profile?.embedding_model || ''); setModels([]); setStatus(''); setServerStatus(null) }, [profile])
  useEffect(() => {
    if (!profile?.id || profile.provider_kind !== 'llama_cpp') return
    void getLocalServerStatus(profile.id).then(setServerStatus).catch(() => setServerStatus(null))
  }, [profile?.id, profile?.provider_kind])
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
    // Blank/0 sends 0: backend treats it as "use the provider default".
    max_tokens: Number.parseInt(maxTokens, 10) > 0 ? Number.parseInt(maxTokens, 10) : 0,
    // Blank embedding URL falls back to the chat base_url (backend/agent/embeddings.py).
    embedding_base_url: embeddingBaseUrl,
    embedding_model: embeddingModel,
    ...(provider === 'llama_cpp'
      ? {
        auto_start: autoStart,
        local_server_binary: serverBinary,
        local_gguf_path: ggufPath,
        local_mmproj_path: mmprojPath,
        // Blank sends the omit sentinel: 0/negative means "leave it to the server".
        local_ctx_size: Number.parseInt(ctxSize, 10) > 0 ? Number.parseInt(ctxSize, 10) : 0,
        local_ngl: ngl === '' ? -1 : Number.parseInt(ngl, 10),
        local_extra_args: extraArgs,
      }
      : {}),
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
  const startServerNow = async () => {
    try {
      const { savedId } = await persistDraft()
      if (!savedId) return setStatus('Save this profile before starting the server.')
      const next = await startLocalServer(savedId)
      setServerStatus(next)
      setStatus(next.running ? 'Local server is running.' : 'Start requested — check the binary and GGUF paths.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not start the local server.')
    }
  }
  const stopServer = async () => {
    const targetId = profile?.id
    if (!targetId) return
    try {
      await stopLocalServer(targetId)
      const next = await getLocalServerStatus(targetId).catch(() => null)
      setServerStatus(next)
      setStatus('Local server stopped.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not stop the local server.')
    }
  }
  const authHint = provider === 'qwen_model_studio'
    ? 'Use an Alibaba Cloud Model Studio API key. Qwen OAuth was discontinued on April 15, 2026.'
    : provider === 'llama_cpp'
      ? 'Local llama.cpp server needs no API key unless started with --api-key.'
      : meta?.supports_oauth
        ? 'OAuth is provider-capable, but this build still uses API-key auth only.'
        : 'API-key auth only in this build.'
  const apiKeyPlaceholder = provider === 'qwen_model_studio' ? 'Model Studio API key' : 'API key (optional)'
  return (
    <div className="space-y-3 rounded-[6px] border border-borderColor bg-[#11161F] p-4">
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Profile name" className="w-full rounded-[6px] border border-borderColor bg-base px-3 py-2 text-sm text-white outline-none" />
      <select value={provider} onChange={(event) => changeProvider(event.target.value)} className="w-full rounded-[6px] border border-borderColor bg-base px-3 py-2 text-sm text-white outline-none">
        {providers.map((item) => <option key={item.kind} value={item.kind}>{item.label} · {item.stability}</option>)}
      </select>
      <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="Base URL" className="w-full rounded-[6px] border border-borderColor bg-base px-3 py-2 text-sm text-white outline-none" />
      <ProviderModelPicker loading={loading} models={models} value={model} onChange={setModel} onLoad={() => void loadAndPersistModels()} />
      {isLlama ? (
        <LlamaAutoStartFields
          autoStart={autoStart}
          onAutoStart={setAutoStart}
          serverBinary={serverBinary}
          onServerBinary={setServerBinary}
          ggufPath={ggufPath}
          onGgufPath={setGgufPath}
          mmprojPath={mmprojPath}
          onMmprojPath={setMmprojPath}
          ctxSize={ctxSize}
          onCtxSize={setCtxSize}
          ngl={ngl}
          onNgl={setNgl}
          extraArgs={extraArgs}
          onExtraArgs={setExtraArgs}
          serverStatus={serverStatus}
          canManageServer={Boolean(profile?.id)}
          onStartServer={() => void startServerNow()}
          onStopServer={() => void stopServer()}
        />
      ) : null}
      <input value={maxTokens} onChange={(event) => setMaxTokens(event.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="Max output tokens (blank = provider default)" className="w-full rounded-[6px] border border-borderColor bg-base px-3 py-2 text-sm text-white outline-none" />
      <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={apiKeyPlaceholder} className="w-full rounded-[6px] border border-borderColor bg-base px-3 py-2 text-sm text-white outline-none" />
      <input value={embeddingBaseUrl} onChange={(event) => setEmbeddingBaseUrl(event.target.value)} placeholder="Embedding base URL (blank = use Base URL above)" className="w-full rounded-[6px] border border-borderColor bg-base px-3 py-2 text-sm text-white outline-none" />
      <input value={embeddingModel} onChange={(event) => setEmbeddingModel(event.target.value)} placeholder="Embedding model (e.g. embeddinggemma-2)" className="w-full rounded-[6px] border border-borderColor bg-base px-3 py-2 text-sm text-white outline-none" />
      <div className="text-[11px] text-text-muted">{authHint}</div>
      {status ? <div className="text-xs text-text-secondary">{status}</div> : null}
      <div className="flex justify-end gap-2">
        {profile ? <button onClick={onCancel} className="rounded-[6px] bg-elevated px-3 py-2 text-sm text-white">Cancel</button> : null}
        <button onClick={() => void submit()} className="rounded-[6px] bg-accentColor px-3 py-2 text-sm text-white">{profile ? 'Update Profile' : 'Save Profile'}</button>
      </div>
    </div>
  )
}

import { fetchBackend } from '../../lib/fetchBackend'
import { fetchBackendJson } from '../../lib/backendJson'
import { BackendRequestError } from '../../lib/backendErrors'
import type { AgentModel, AgentProfile, AgentProvider, AgentThread, AgentThreadSummary, ChatStartResponse } from './types'

export const listProviders = async () => {
  const data = await fetchBackendJson<{ providers: AgentProvider[] }>('/agent/providers')
  return data.providers
}

export const listProfiles = async () => {
  const data = await fetchBackendJson<{ profiles: AgentProfile[] }>('/agent/profiles')
  return data.profiles
}

export const listProfilesWithSecrets = async () => {
  const profiles = await listProfiles()
  const secrets = await Promise.all(profiles.map(async (profile) => ({
    id: profile.id,
    has_secret: Boolean(await getSecret(profile.id)),
  })))
  return profiles.map((profile) => ({
    ...profile,
    has_secret: secrets.find((item) => item.id === profile.id)?.has_secret ?? profile.has_secret,
  }))
}

export const saveProfile = async (body: Record<string, unknown>) =>
  fetchBackendJson<AgentProfile>('/agent/profiles', { method: 'POST', body: JSON.stringify(body) })

export const patchProfile = async (profileId: string, body: Record<string, unknown>) =>
  fetchBackendJson<AgentProfile>(`/agent/profiles/${profileId}`, { method: 'PATCH', body: JSON.stringify(body) })

export const deleteProfile = async (profileId: string) =>
  fetchBackend(`/agent/profiles/${profileId}`, { method: 'DELETE' })

export const connectProfile = async (profileId: string, apiKey?: string) => {
  const secret = apiKey ?? await getSecret(profileId)
  return fetchBackendJson<{ status: string; message?: string; model_count?: number; tool_capable_count?: number }>(
    `/agent/profiles/${profileId}/connect`,
    { method: 'POST', body: JSON.stringify({ api_key: secret ?? null }) },
  )
}

export const listModels = async (profileId: string, apiKey?: string) => {
  const secret = apiKey ?? await getSecret(profileId)
  try {
    return (await fetchBackendJson<{ models: AgentModel[] }>(
      '/agent/models',
      { method: 'POST', body: JSON.stringify({ profile_id: profileId, api_key: secret ?? null }) },
    )).models
  } catch (error) {
    if (!(error instanceof BackendRequestError) || error.status !== 405) throw error
    return (await fetchBackendJson<{ models: AgentModel[] }>(
      `/agent/models?profile_id=${encodeURIComponent(profileId)}`,
    )).models
  }
}

/** Save api_key to Electron secure storage (never written to backend profile JSON). */
export const saveSecret = async (profileId: string, apiKey: string) => {
  await window.electronAPI.agentSetSecret(profileId, apiKey)
}

export const getSecret = async (profileId: string): Promise<string | null> =>
  window.electronAPI.agentGetSecret(profileId)

export const deleteSecret = async (profileId: string) =>
  window.electronAPI.agentDeleteSecret(profileId)

/** Start a chat turn. Returns thread_id immediately; events arrive via SSE. */
export const startChat = async (profileId: string, message: string, threadId?: string): Promise<ChatStartResponse> => {
  const apiKey = await getSecret(profileId)
  return fetchBackendJson<ChatStartResponse>('/agent/chat', {
    method: 'POST',
    body: JSON.stringify({ profile_id: profileId, message, thread_id: threadId ?? null, api_key: apiKey }),
  })
}

/** Cancel a running thread (signals the backend worker to stop). */
export const cancelChat = async (threadId: string) =>
  fetchBackendJson<{ status: string }>(`/agent/threads/${threadId}/cancel`, { method: 'POST', body: '{}' })

/** List persisted thread summaries. */
export const listThreads = async (limit = 50) => {
  const data = await fetchBackendJson<{ threads: AgentThreadSummary[] }>(`/agent/threads?limit=${limit}`)
  return data.threads
}

export const deleteThread = async (threadId: string) =>
  fetchBackend(`/agent/threads/${threadId}`, { method: 'DELETE' })

export type AgentEventPayload = { kind: string; payload: Record<string, unknown>; at: number }

/** Subscribe to the SSE event stream for a thread. Returns an unsubscribe function. */
export const subscribeToEvents = (
  threadId: string,
  onEvent: (event: AgentEventPayload) => void,
  since = 0,
): (() => void) => {
  let es: EventSource | null = null
  let cancelled = false

  void (async () => {
    const port: number = await window.electronAPI.getBackendPort()
    if (cancelled) return
    const url = `http://127.0.0.1:${port}/agent/threads/${threadId}/events?since=${since}`
    es = new EventSource(url)
    es.onmessage = (e) => {
      try { onEvent(JSON.parse(e.data as string)) } catch { /* ignore */ }
    }
    es.onerror = () => es?.close()
  })()

  return () => {
    cancelled = true
    es?.close()
  }
}

export const getThread = async (threadId: string) =>
  fetchBackendJson<AgentThread>(`/agent/threads/${threadId}`)

export const approveAction = async (approvalId: string) =>
  fetchBackendJson<{ status: string }>(`/agent/tool-approvals/${approvalId}`, { method: 'POST', body: '{}' })

export const rejectAction = async (approvalId: string) =>
  fetchBackendJson<{ status: string }>(`/agent/tool-approvals/${approvalId}/reject`, { method: 'POST', body: '{}' })

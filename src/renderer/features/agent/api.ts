import { fetchBackend } from '../../lib/fetchBackend'
import { fetchBackendJson } from '../../lib/backendJson'
import { BackendRequestError } from '../../lib/backendErrors'
import type { AgentModel, AgentProfile, AgentProvider, AgentThread, AgentThreadSummary, ChatStartResponse, LocalServerStatus } from './types'
import type { UIStateSnapshot } from './context/types'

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

export const getLocalServerStatus = async (profileId: string) =>
  fetchBackendJson<LocalServerStatus>(`/agent/profiles/${profileId}/local-server/status`)

export const startLocalServer = async (profileId: string) =>
  fetchBackendJson<LocalServerStatus & { started?: boolean }>(`/agent/profiles/${profileId}/local-server/start`, { method: 'POST', body: '{}' })

export const stopLocalServer = async (profileId: string) =>
  fetchBackendJson<{ stopped: boolean }>(`/agent/profiles/${profileId}/local-server/stop`, { method: 'POST', body: '{}' })

/** Save api_key to Electron secure storage (never written to backend profile JSON). */
export const saveSecret = async (profileId: string, apiKey: string) => {
  await window.electronAPI.agentSetSecret(profileId, apiKey)
}

export const getSecret = async (profileId: string): Promise<string | null> =>
  window.electronAPI.agentGetSecret(profileId)

export const deleteSecret = async (profileId: string) =>
  window.electronAPI.agentDeleteSecret(profileId)

export const putAgentContext = async (snapshot: UIStateSnapshot) =>
  fetchBackendJson<{ snapshot: UIStateSnapshot }>('/agent/context', {
    method: 'PUT',
    body: JSON.stringify(snapshot),
  })

export const resetAgentContext = async (projectId?: string | null) =>
  fetchBackendJson<{ status: string }>('/agent/context/reset', {
    method: 'POST',
    body: JSON.stringify({ project_id: projectId ?? null }),
  })

/** Start a chat turn. Returns thread_id immediately; events arrive via SSE. */
export const startChat = async (
  profileId: string,
  message: string,
  threadId?: string,
  snapshot?: UIStateSnapshot,
): Promise<ChatStartResponse> => {
  const apiKey = await getSecret(profileId)
  return fetchBackendJson<ChatStartResponse>('/agent/chat', {
    method: 'POST',
    body: JSON.stringify({
      profile_id: profileId,
      message,
      thread_id: threadId ?? null,
      api_key: apiKey,
      ui_snapshot: snapshot ?? null,
    }),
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

/** Subscribe to the SSE event stream for a thread. Returns an unsubscribe function.
 *  Automatically reconnects with exponential backoff (1 s → 30 s) if the
 *  connection drops (e.g. screen lock / network blip). Stops reconnecting once
 *  a terminal event (done | cancelled | error) has been received. */
export const subscribeToEvents = (
  threadId: string,
  onEvent: (event: AgentEventPayload) => void,
  since = 0,
): (() => void) => {
  let es: EventSource | null = null
  let cancelled = false
  let isDone = false          // set after a terminal event — stops reconnecting
  let retryCount = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let lastSince = since       // tracks resume position across reconnects

  const connect = async () => {
    if (cancelled || isDone) return
    const port: number = await window.electronAPI.getBackendPort()
    if (cancelled || isDone) return
    const url = `http://127.0.0.1:${port}/agent/threads/${threadId}/events?since=${lastSince}`
    es = new EventSource(url)

    es.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data as string) as AgentEventPayload
        // The backend treats `since` as an event index, not a timestamp.
        lastSince += 1
        retryCount = 0
        if (event.kind === 'done' || event.kind === 'cancelled' || event.kind === 'error') {
          isDone = true
        }
        onEvent(event)
      } catch { /* ignore malformed frames */ }
    }

    es.onerror = () => {
      es?.close()
      es = null
      if (!cancelled && !isDone) {
        // Exponential backoff: 1 s, 2 s, 4 s … capped at 30 s
        const delay = Math.min(1_000 * 2 ** retryCount, 30_000)
        retryCount++
        retryTimer = setTimeout(() => { void connect() }, delay)
      }
    }
  }

  void connect()

  return () => {
    cancelled = true
    if (retryTimer) clearTimeout(retryTimer)
    es?.close()
  }
}

export const getThread = async (threadId: string) =>
  fetchBackendJson<AgentThread>(`/agent/threads/${threadId}`)

export const approveAction = async (approvalId: string) =>
  fetchBackendJson<{ status: string }>(`/agent/tool-approvals/${approvalId}`, { method: 'POST', body: '{}' })

export const rejectAction = async (approvalId: string) =>
  fetchBackendJson<{ status: string }>(`/agent/tool-approvals/${approvalId}/reject`, { method: 'POST', body: '{}' })

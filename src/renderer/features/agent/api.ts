import { fetchBackend } from '../../lib/fetchBackend'
import { fetchBackendJson } from '../../lib/backendJson'
import type { AgentModel, AgentProfile, AgentProvider, AgentThread } from './types'

export const listProviders = async () => {
  const data = await fetchBackendJson<{ providers: AgentProvider[] }>('/agent/providers')
  return data.providers
}

export const listProfiles = async () => {
  const data = await fetchBackendJson<{ profiles: AgentProfile[] }>('/agent/profiles')
  return data.profiles
}

export const saveProfile = async (body: Record<string, unknown>) =>
  fetchBackendJson<AgentProfile>('/agent/profiles', { method: 'POST', body: JSON.stringify(body) })

export const patchProfile = async (profileId: string, body: Record<string, unknown>) =>
  fetchBackendJson<AgentProfile>(`/agent/profiles/${profileId}`, { method: 'PATCH', body: JSON.stringify(body) })

export const deleteProfile = async (profileId: string) =>
  fetchBackend(`/agent/profiles/${profileId}`, { method: 'DELETE' })

export const connectProfile = async (profileId: string, apiKey?: string) =>
  fetchBackendJson<{ status: string; message?: string; model_count?: number }>(`/agent/profiles/${profileId}/connect`, { method: 'POST', body: JSON.stringify({ api_key: apiKey ?? null }) })

export const listModels = async (profileId: string) =>
  (await fetchBackendJson<{ models: AgentModel[] }>(`/agent/models?profile_id=${profileId}`)).models

export const sendMessage = async (profileId: string, message: string, threadId?: string) =>
  fetchBackendJson<AgentThread>('/agent/chat', { method: 'POST', body: JSON.stringify({ profile_id: profileId, message, thread_id: threadId ?? null }) })

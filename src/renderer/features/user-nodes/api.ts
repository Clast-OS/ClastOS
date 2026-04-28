import { fetchBackendJson } from '../../lib/backendJson'
import type { UserNodeContractPayload, UserNodeRecord, UserNodeRunPayload, UserNodeRunResult } from './types'

export async function listUserNodes(): Promise<UserNodeRecord[]> {
  const data = await fetchBackendJson<{ nodes: UserNodeRecord[] }>('/user-nodes')
  return data.nodes
}

export async function runUserNode(
  nodeId: string,
  payload: UserNodeRunPayload,
): Promise<UserNodeRunResult> {
  return fetchBackendJson<UserNodeRunResult>(`/user-nodes/${nodeId}/run`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function runAndPersistUserNode(
  nodeId: string,
  payload: UserNodeRunPayload,
): Promise<UserNodeRunResult> {
  return fetchBackendJson<UserNodeRunResult>(`/user-nodes/${nodeId}/run-and-persist`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function saveProjectUserNode(
  payload: UserNodeContractPayload,
): Promise<UserNodeRecord> {
  return fetchBackendJson<UserNodeRecord>('/user-nodes/project-contracts', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

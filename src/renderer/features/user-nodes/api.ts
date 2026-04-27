import { fetchBackendJson } from '../../lib/backendJson'
import type { UserNodeRecord, UserNodeRunPayload, UserNodeRunResult } from './types'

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

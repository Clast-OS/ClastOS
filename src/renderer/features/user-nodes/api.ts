import { fetchBackendJson } from '../../lib/backendJson'
import type { UserNodeRecord } from './types'

export async function listUserNodes(): Promise<UserNodeRecord[]> {
  const data = await fetchBackendJson<{ nodes: UserNodeRecord[] }>('/user-nodes')
  return data.nodes
}

import { fetchBackendJson } from '../../lib/backendJson'
import type { UserNodeContractPayload, UserNodeParam, UserNodeRecord, UserNodeRunPayload, UserNodeRunResult } from './types'
import type { UserNodeSourcePayload } from './userNodeEditorDraft'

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

export async function runScopedUserNode(
  nodeId: string,
  payload: { scope: unknown; params?: Record<string, unknown>; timeout_seconds?: number },
): Promise<UserNodeRunResult> {
  return fetchBackendJson<UserNodeRunResult>(`/user-nodes/${nodeId}/run-scoped`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function runScopedAndPersistUserNode(
  nodeId: string,
  payload: { scope: unknown; params?: Record<string, unknown>; outputConfig?: Record<string, unknown> },
): Promise<UserNodeRunResult> {
  return fetchBackendJson<UserNodeRunResult>(`/user-nodes/${nodeId}/run-scoped-and-persist`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function saveProjectUserNode(
  payload: UserNodeContractPayload & UserNodeSourcePayload,
): Promise<UserNodeRecord> {
  return fetchBackendJson<UserNodeRecord>('/user-nodes/project-contracts', {
    method: 'POST',
    body: JSON.stringify({ ...payload, params: payload.params.map(normalizeParam) }),
  })
}

export async function getUserNodeSource(nodeId: string): Promise<UserNodeSourcePayload> {
  return fetchBackendJson<UserNodeSourcePayload>(`/user-nodes/${nodeId}/source`)
}

function normalizeParam(param: UserNodeParam): UserNodeParam {
  const numeric = param.type === 'number'
    ? { default: numericOrNull(param.default), min: numericOrNull(param.min), max: numericOrNull(param.max) }
    : { min: numericOrNull(param.min), max: numericOrNull(param.max) }
  return { ...param, ...numeric }
}

function numericOrNull(value: unknown): number | null {
  if (value == null || value === '') return null
  const next = Number(value)
  return Number.isFinite(next) ? next : null
}

import { fetchBackendJson } from '../../lib/backendClient'
import type { ZoneDatasetMeta, ZoneDataset, ZoneEditOp, ZoneEditResult } from './types/zoneTypes'

const BASE = '/zones/datasets'

export async function fetchZoneDatasets(wellId: string): Promise<ZoneDatasetMeta[]> {
  return fetchBackendJson<ZoneDatasetMeta[]>(`${BASE}?well_id=${wellId}`)
}

export async function fetchZoneDataset(datasetId: string): Promise<ZoneDataset> {
  return fetchBackendJson<ZoneDataset>(`${BASE}/${datasetId}`)
}

export async function createZoneDataset(params: {
  well_id: string
  name: string
  kind: string
  envelope_top_md: number
  envelope_base_md: number
  description?: string
}): Promise<ZoneDataset> {
  return fetchBackendJson<ZoneDataset>(BASE, {
    method: 'POST',
    body: JSON.stringify(params),
  })
}

export async function patchZoneDataset(
  datasetId: string,
  patch: Partial<ZoneDatasetMeta>,
): Promise<ZoneDatasetMeta> {
  return fetchBackendJson<ZoneDatasetMeta>(`${BASE}/${datasetId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export async function deleteZoneDataset(datasetId: string): Promise<void> {
  await fetchBackendJson<void>(`${BASE}/${datasetId}`, { method: 'DELETE' })
}

export async function postZoneEdit(
  datasetId: string,
  ops: ZoneEditOp[],
  base_seq: number,
): Promise<ZoneEditResult> {
  return fetchBackendJson<ZoneEditResult>(`${BASE}/${datasetId}/edit`, {
    method: 'POST',
    body: JSON.stringify({
      ops: ops.map((op) => ({ ...op, type: typeof op.type === 'string' ? op.type : op.op })),
      base_seq,
    }),
  }, 1)
}

export async function undoZoneEdit(datasetId: string): Promise<ZoneDataset> {
  return fetchBackendJson<ZoneDataset>(`${BASE}/${datasetId}/undo`, {
    method: 'POST',
  })
}

export async function fetchZoneJournal(datasetId: string): Promise<unknown[]> {
  return fetchBackendJson<unknown[]>(`${BASE}/${datasetId}/journal`)
}

import { useProjectStore } from '../../shared/stores/projectStore'
import { crossplotDatasetSelectionId } from '../crossplot/crossplotDatasetSelectionId'
import { resolveCrossplotWellColor } from '../crossplot/resolveCrossplotWellColor'
import type { CrossplotDataset } from '../crossplot/types'
import type { UserNodeInput } from './types'
import { isObject, stringFromUnknown } from './userNodePlotValues'

type Row = Record<string, unknown>
interface EndpointRow {
  key: string
  wellId: string
  wellName: string
  zoneName: string
  color: string
  rowOverride: Row | null
}

export function inputRows(request: { scope?: unknown; inputs?: Row }, input: UserNodeInput): Row[] {
  const scope = request.scope
  const rows = isObject(scope) && Array.isArray(scope.resolved) ? scope.resolved.filter(isObject) : []
  const requirements = [
    ['measurement', input.requirements.measurements],
    ['curve_name', input.requirements.curve_names],
    ['dataset_type', input.requirements.dataset_types],
  ] as const
  const matches = rows.filter((row) => requirements.every(([key, values]) => (
    values.length === 0 || typeof row[key] !== 'string' || values.includes(row[key])
  )))
  if (matches.length) return matches
  const direct = request.inputs?.[input.id]
  if (!isObject(direct) || typeof direct.curve_id !== 'string') return []
  return [{
    curve_id: direct.curve_id,
    curve_name: stringFromUnknown(direct.curve_name) ?? direct.curve_id,
    well_id: stringFromUnknown(direct.well_id),
    well_name: stringFromUnknown(direct.well_name),
    dataset_id: stringFromUnknown(direct.dataset_id),
    dataset_name: stringFromUnknown(direct.dataset_name),
  }]
}

export function datasetSelections(rows: Row[]): CrossplotDataset[] {
  const selections: CrossplotDataset[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const wellId = stringFromUnknown(row.well_id)
    if (!wellId) continue
    const datasetId = stringFromUnknown(row.dataset_id)
    const selectionId = crossplotDatasetSelectionId({ wellId, datasetId })
    if (seen.has(selectionId)) continue
    seen.add(selectionId)
    const well = useProjectStore.getState().wells.find((item) => item.well_id === wellId)
    selections.push({
      selectionId, wellId, datasetId,
      wellName: stringFromUnknown(row.well_name) || well?.well_name || wellId,
      datasetName: stringFromUnknown(row.dataset_name) || (datasetId ? well?.datasets.find((item) => item.id === datasetId)?.name || datasetId : 'All datasets'),
      color: resolveCrossplotWellColor(selections, wellId),
      visible: true,
    })
  }
  return selections
}

export function endpointRows(rows: Row[], params: Row): EndpointRow[] {
  const overrides = isObject(params.endpoint_overrides) ? params.endpoint_overrides : {}
  const datasets = datasetSelections(rows)
  const byKey = new Map<string, EndpointRow>()
  for (const row of rows) {
    const wellId = stringFromUnknown(row.well_id)
    if (!wellId) continue
    const dataset = datasets.find((item) => item.wellId === wellId)
    const wellName = stringFromUnknown(row.well_name) ?? (useProjectStore.getState().wells.find((well) => well.well_id === wellId)?.well_name || wellId)
    const zones = Array.isArray(row.zones) && row.zones.length ? row.zones : [{ zone_id: 'full', zone_name: 'Full interval' }]
    for (const zone of zones) {
      if (!isObject(zone)) continue
      const key = `${wellId}:${stringFromUnknown(zone.zone_id) ?? 'full'}`
      if (byKey.has(key)) continue
      byKey.set(key, {
        key, wellId, wellName,
        zoneName: stringFromUnknown(zone.zone_name) ?? 'Full interval',
        color: dataset?.color ?? '#06B6D4',
        rowOverride: isObject(overrides[key]) ? overrides[key] : null,
      })
    }
  }
  return byKey.size ? [...byKey.values()] : [{ key: 'default:full', wellId: 'default', wellName: 'Default', zoneName: 'All rows', color: '#06B6D4', rowOverride: null }]
}

export function scopedRowKeys(rows: Row[]) {
  const keys = new Set<string>()
  for (const row of rows) {
    const wellId = stringFromUnknown(row.well_id)
    if (!wellId) continue
    const zones = Array.isArray(row.zones) ? row.zones : []
    if (!zones.length) keys.add(`${wellId}:full`)
    for (const zone of zones) {
      if (isObject(zone)) keys.add(`${wellId}:${stringFromUnknown(zone.zone_id) ?? 'full'}`)
    }
  }
  return [...keys]
}

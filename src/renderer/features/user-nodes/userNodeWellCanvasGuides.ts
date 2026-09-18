import { fetchBackendJson } from '../../lib/backendClient'
import type {
  EndpointGuidePlan,
  GuideCurveData,
  GuideSource,
  GuideStats,
  ScopePlanRow,
  ScopedGuideRow,
  UserNodeWellCanvasInputPlan,
  UserNodeWellCanvasLaunchRequest,
  UserNodeWellCanvasPlan,
} from './userNodeWellCanvasTypes'
import {
  CURVE_DATA_READY_DELAY_MS,
  CURVE_DATA_READY_RETRIES,
  isObject,
  numberFromUnknown,
  readGuideSource,
} from './userNodeWellCanvasTypes'
import type { UserNodeRecord } from './types'

export function resolveGuideEndpoint(
  param: Pick<UserNodeRecord['params'][number], 'scope' | 'endpoint' | 'type'>,
  targetScope: string,
) {
  if (param.type !== 'number') return null
  if (param.scope !== targetScope) return null
  return param.endpoint === 'min' || param.endpoint === 'max' ? param.endpoint : 'value'
}

export function inferGuideSource(
  paramId: string,
  endpoint: 'min' | 'max' | 'value',
  fallback: unknown,
  params: Record<string, unknown>,
) {
  const explicitSource = readGuideSource(params[`${paramId}_source`])
  if (explicitSource) return explicitSource
  const direct = numberFromUnknown(params[paramId])
  const manual = numberFromUnknown(params[`${paramId}_manual`])
  if (direct != null || manual != null) {
    if (endpoint === 'min' && paramId === 'gr_min' && direct === 10) return 'default_10'
    if (endpoint === 'max' && paramId === 'gr_max' && direct === 150) return 'default_150'
    return 'manual'
  }
  if (endpoint === 'value') return 'manual'
  if (endpoint === 'min' && paramId === 'gr_min' && numberFromUnknown(fallback) === 10) return 'default_10'
  if (endpoint === 'max' && paramId === 'gr_max' && numberFromUnknown(fallback) === 150) return 'default_150'
  return endpoint === 'min' ? 'p5' : 'p95'
}

export function resolveGuideValue(
  source: GuideSource,
  paramId: string,
  fallback: unknown,
  params: Record<string, unknown>,
) {
  const direct = numberFromUnknown(params[paramId])
  const manual = numberFromUnknown(params[`${paramId}_manual`])
  const derived = sourceGuideValue(source, null, null, manual ?? direct)
  if (derived != null) return derived
  if (direct != null) return direct
  if (manual != null) return manual
  return numberFromUnknown(fallback)
}

export function computeGuideStats(values: Array<number | null> | number[]) {
  const sorted = values
    .map((value) => typeof value === 'number' && Number.isFinite(value) ? value : null)
    .filter((value): value is number => value != null)
    .sort((left, right) => left - right)
  if (sorted.length === 0) return null
  const mid = Math.floor(sorted.length / 2)
  const at = (ratio: number) => sorted[Math.max(0, Math.min(sorted.length - 1, Math.round((sorted.length - 1) * ratio)))]
  return {
    p5: at(0.05),
    p95: at(0.95),
    min_value: sorted[0],
    max_value: sorted[sorted.length - 1],
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
  } satisfies GuideStats
}

export function sourceGuideValue(
  source: GuideSource,
  stats: GuideStats | null,
  globalStats: GuideStats | null,
  manual: number | null,
) {
  if (source === 'manual') return manual
  if (source === 'default_10') return 10
  if (source === 'default_150') return 150
  if (source === 'global_p5') return globalStats?.p5 ?? null
  if (source === 'global_p95') return globalStats?.p95 ?? null
  return stats?.[source as keyof GuideStats] ?? null
}

export async function fetchCurveDataWithRetry(curveId: string) {
  let lastError: unknown = null
  for (let attempt = 0; attempt < CURVE_DATA_READY_RETRIES; attempt += 1) {
    try {
      return await fetchBackendJson<GuideCurveData>(`/curve-data/${curveId}?max_points=20000`)
    } catch (error) {
      lastError = error
      if (attempt === CURVE_DATA_READY_RETRIES - 1) break
      await new Promise((resolve) => window.setTimeout(resolve, CURVE_DATA_READY_DELAY_MS))
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Saved output curve is not ready yet.')
}

export async function materializeGuidePlans(
  request: UserNodeWellCanvasLaunchRequest,
  plan: UserNodeWellCanvasPlan,
  inputPlan: UserNodeWellCanvasInputPlan,
): Promise<Array<EndpointGuidePlan & { value: number }>> {
  const scopedGuides = await materializeScopedGuidePlans(request, plan, inputPlan)
  if (scopedGuides.length > 0) return scopedGuides
  const { guides, inputCurveId } = inputPlan
  if (!inputCurveId || guides.every((guide) => Number.isFinite(guide.value ?? NaN))) {
    return guides
      .filter((guide): guide is EndpointGuidePlan & { value: number } => Number.isFinite(guide.value ?? NaN))
      .map((guide) => ({ ...guide, value: guide.value as number }))
  }
  const curve = await fetchCurveDataWithRetry(inputCurveId)
  const stats = computeGuideStats(Array.isArray(curve.value) ? curve.value : [])
  return guides
    .map((guide) => {
      if (Number.isFinite(guide.value ?? NaN)) return { ...guide, value: guide.value as number }
      const derived = sourceGuideValue(guide.source, stats, stats, guide.manualValue)
      const value = derived ?? guide.fallbackValue
      return Number.isFinite(value ?? NaN) ? { ...guide, value: value as number } : null
    })
    .filter((guide): guide is EndpointGuidePlan & { value: number } => guide != null)
}

async function materializeScopedGuidePlans(
  request: UserNodeWellCanvasLaunchRequest,
  plan: UserNodeWellCanvasPlan,
  inputPlan: UserNodeWellCanvasInputPlan,
): Promise<Array<EndpointGuidePlan & { value: number }>> {
  if (request.mode !== 'scoped' || !inputPlan.inputCurveId || inputPlan.guides.length === 0) return []
  const rows = expandScopedGuideRows(matchScopedRows(readScopedRows(request.scope), inputPlan.input))
  if (rows.length === 0) return []
  const selectedRow = selectScopedGuideRow(rows, plan, inputPlan.inputCurveId)
  if (!selectedRow) return []
  const { byRow, globalStats } = await computeScopedGuideRowStats(rows)
  const rowStats = byRow[selectedRow.key] ?? null
  const rowOverride = readRowOverride(request.params, selectedRow.key)
  return inputPlan.guides
    .map<EndpointGuidePlan & { value: number } | null>((guide) => {
      const source = readGuideSource(rowOverride?.[guide.sourceId]) ?? guide.source
      const manualValue = numberFromUnknown(rowOverride?.[guide.manualId]) ?? guide.manualValue
      const value = sourceGuideValue(source, rowStats, globalStats, manualValue) ?? guide.value ?? guide.fallbackValue
      return Number.isFinite(value ?? NaN) ? { ...guide, source, manualValue, value: value as number, scopedRowKey: selectedRow.key } : null
    })
    .filter((guide): guide is EndpointGuidePlan & { value: number } => guide != null)
}

export function readScopedRows(scope: unknown) {
  if (!isObject(scope) || !Array.isArray(scope.resolved)) return []
  return scope.resolved.filter((item): item is Record<string, unknown> => isObject(item))
}

export function uniqueWellIdsFromScope(scope: unknown) {
  return Array.from(new Set(readScopedRows(scope)
    .map((row) => (typeof row.well_id === 'string' ? row.well_id : null))
    .filter((value): value is string => Boolean(value))))
}

export function scopePlanRows(scope: unknown): ScopePlanRow[] {
  const rows = readScopedRows(scope)
  const byWell = new Map<string, ScopePlanRow>()
  rows.forEach((row) => {
    const wellId = typeof row.well_id === 'string' ? row.well_id : null
    if (!wellId || byWell.has(wellId)) return
    byWell.set(wellId, {
      wellId,
      wellName: typeof row.well_name === 'string' ? row.well_name : null,
      datasetId: typeof row.dataset_id === 'string' ? row.dataset_id : null,
      curveId: typeof row.curve_id === 'string' ? row.curve_id : null,
    })
  })
  return Array.from(byWell.values())
}

export function matchScopedRows(rows: Record<string, unknown>[], input: UserNodeWellCanvasLaunchRequest['node']['inputs'][number]) {
  return rows.filter((row) => {
    const requirements = input.requirements
    if (requirements.measurements.length > 0 && typeof row.measurement === 'string' && !requirements.measurements.includes(row.measurement)) return false
    if (requirements.curve_names.length > 0 && typeof row.curve_name === 'string' && !requirements.curve_names.includes(row.curve_name)) return false
    if (requirements.dataset_types.length > 0 && typeof row.dataset_type === 'string' && !requirements.dataset_types.includes(row.dataset_type)) return false
    return true
  })
}

export function selectUniqueCurveId(rows: Record<string, unknown>[]) {
  const curveIds = Array.from(new Set(rows
    .map((row) => (typeof row.curve_id === 'string' ? row.curve_id : null))
    .filter((value): value is string => Boolean(value))))
  return curveIds.length === 1 ? curveIds[0] : null
}

function expandScopedGuideRows(rows: Record<string, unknown>[]) {
  return rows.flatMap<ScopedGuideRow>((row) => {
    const wellId = typeof row.well_id === 'string' ? row.well_id : null
    const datasetId = typeof row.dataset_id === 'string' ? row.dataset_id : null
    const curveId = typeof row.curve_id === 'string' ? row.curve_id : null
    if (!wellId || !datasetId || !curveId) return []
    const zones = Array.isArray(row.zones) ? row.zones.filter((zone): zone is Record<string, unknown> => isObject(zone)) : []
    if (zones.length === 0) {
      return [{ key: `${wellId}:full`, wellId, datasetId, curveId, topMd: null, baseMd: null }]
    }
    return zones.map((zone) => ({
      key: `${wellId}:${typeof zone.zone_id === 'string' ? zone.zone_id : 'full'}`,
      wellId,
      datasetId,
      curveId,
      topMd: numberFromUnknown(zone.top_md),
      baseMd: numberFromUnknown(zone.base_md),
    }))
  })
}

async function computeScopedGuideRowStats(rows: ScopedGuideRow[]) {
  const cache = new Map<string, GuideCurveData>()
  const entries = await Promise.all(rows.map(async (row) => {
    const cached = cache.get(row.curveId)
    const data = cached ?? await fetchBackendJson<GuideCurveData>(`/curve-data/${row.curveId}?max_points=20000`)
    if (!cached) cache.set(row.curveId, data)
    const values = clippedValues(data, row.topMd, row.baseMd)
    return { key: row.key, values, stats: computeGuideStats(values) }
  }))
  return {
    byRow: Object.fromEntries(entries.map((entry) => [entry.key, entry.stats])),
    globalStats: computeGuideStats(entries.flatMap((entry) => entry.values)),
  }
}

function clippedValues(data: GuideCurveData, topMd: number | null, baseMd: number | null) {
  const depth = Array.isArray(data.depth) ? data.depth : []
  const values = Array.isArray(data.value) ? data.value : []
  return depth.flatMap((depthValue, index) => {
    const value = values[index]
    if (!Number.isFinite(depthValue) || !Number.isFinite(value ?? NaN)) return []
    if (topMd != null && baseMd != null && (depthValue < topMd || depthValue > baseMd)) return []
    return [Number(value)]
  })
}

function selectScopedGuideRow(
  rows: ScopedGuideRow[],
  plan: UserNodeWellCanvasPlan,
  inputCurveId: string,
) {
  const sameWell = rows.filter((row) => row.wellId === plan.wellId)
  const sameCurve = sameWell.filter((row) => row.curveId === inputCurveId)
  const sameDataset = sameCurve.filter((row) => row.datasetId === plan.datasetId)
  return sameDataset[0] ?? sameCurve[0] ?? sameWell[0] ?? null
}

function readRowOverride(params: Record<string, unknown>, rowKey: string) {
  const overrides = isObject(params.endpoint_overrides) ? params.endpoint_overrides : null
  return overrides && isObject(overrides[rowKey]) ? overrides[rowKey] : null
}

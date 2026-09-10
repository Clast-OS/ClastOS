import { useProjectStore } from '../../shared/stores/projectStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../crossplot/crossplotStore.defaults'
import { useCrossplotStore } from '../crossplot/crossplotStore'
import { crossplotDatasetSelectionId } from '../crossplot/crossplotDatasetSelectionId'
import { axisDefaults } from '../crossplot/components/panels/axisDefaults'
import type { CrossplotConfig, CrossplotDataset, CrossplotFilter, CrossplotTrendline } from '../crossplot/types'

export type CrossplotAxisPayload = { curve_id?: string; curve_name?: string; quantity_type?: string | null } | null | undefined
export type CrossplotDatasetPayload = { selection_id?: string; well_id?: string; well_name?: string; dataset_id?: string | null; dataset_name?: string; visible?: boolean }
export type CrossplotFilterPayload = {
  filter_id?: string
  type?: CrossplotFilter['type']
  label?: string
  enabled?: boolean
  logic?: CrossplotFilter['logic']
  inverted?: boolean
  color?: string | null
  depth_from?: number
  depth_to?: number
  formation_names?: string[]
  cluster_curve_id?: string
  cluster_ids?: number[]
  expression_curve_id?: string
  expression_curve_name?: string
  conditions?: CrossplotFilter['conditions']
  well_ids?: string[]
}
export type CrossplotTrendlinePayload = {
  trendline_id?: string
  label?: string
  type?: string
  degree?: number
  apply_to?: string
  visible?: boolean
  color?: string
  r2?: number
  rmse?: number
  cv_r2_mean?: number | null
  equation_str?: string
  curve_points?: { x: number; y: number }[]
  ci_upper?: { x: number; y: number }[] | null
  ci_lower?: { x: number; y: number }[] | null
  workflow_instance_id?: string | null
}

export function createChartConfig(name: string, params: Record<string, unknown>): Omit<CrossplotConfig, 'chartId'> {
  const base = Object.fromEntries(
    Object.entries(CROSSPLOT_STORE_DEFAULTS.createDefaultChart(name)).filter(([key]) => key !== 'chartId'),
  ) as Omit<CrossplotConfig, 'chartId'>
  const config: Omit<CrossplotConfig, 'chartId'> = {
    ...base,
    name,
    datasets: Array.isArray(params.datasets) ? params.datasets.map((dataset) => normalizeDataset(dataset as CrossplotDatasetPayload)).filter(Boolean) as CrossplotDataset[] : [],
    colorBy: typeof params.color_by === 'string' ? params.color_by as CrossplotConfig['colorBy'] : base.colorBy,
    intervalMode: typeof params.interval_mode === 'string' ? params.interval_mode as CrossplotConfig['intervalMode'] : base.intervalMode,
    zoneDatasetName: getNullableString(params.zone_dataset_name),
    zoneNames: Array.isArray(params.zone_names) ? params.zone_names.filter((value): value is string => typeof value === 'string') : [],
    showMineralLines: typeof params.show_mineral_lines === 'boolean' ? params.show_mineral_lines : base.showMineralLines,
    showXHist: typeof params.show_x_hist === 'boolean' ? params.show_x_hist : base.showXHist,
    showYHist: typeof params.show_y_hist === 'boolean' ? params.show_y_hist : base.showYHist,
  }
  applyAxisUpdate(config, 'x', params.x_curve as CrossplotAxisPayload)
  applyAxisUpdate(config, 'y', params.y_curve as CrossplotAxisPayload)
  config.colorCurve = normalizeAxis(params.color_curve as CrossplotAxisPayload)
  return config
}

export function applyAxisUpdate(target: Partial<CrossplotConfig>, axis: 'x' | 'y', payload: CrossplotAxisPayload) {
  const normalized = normalizeAxis(payload)
  if (!normalized) return
  const defaults = axisDefaults(axis, payload?.quantity_type ?? null)
  if (axis === 'x') {
    target.xCurve = normalized
    target.xLog = defaults.log
    target.xMin = defaults.min
    target.xMax = defaults.max
    target.xReversed = defaults.reversed
    return
  }
  target.yCurve = normalized
  target.yLog = defaults.log
  target.yMin = defaults.min
  target.yMax = defaults.max
  target.yReversed = defaults.reversed
}

export function normalizeDataset(payload: CrossplotDatasetPayload | undefined): CrossplotDataset | null {
  const wellId = getString(payload?.well_id)
  if (!wellId) return null
  const datasetId = getNullableString(payload?.dataset_id)
  return {
    selectionId: getString(payload?.selection_id) || crossplotDatasetSelectionId({ datasetId, wellId }),
    wellId,
    wellName: getString(payload?.well_name) || resolveWellName(wellId),
    datasetId,
    datasetName: getString(payload?.dataset_name) || resolveDatasetName(wellId, datasetId),
    color: resolveColorForWell(wellId),
    visible: payload?.visible !== false,
  }
}

export function normalizeFilter(payload: CrossplotFilterPayload | undefined): CrossplotFilter | null {
  const type = payload?.type
  if (!type) return null
  return {
    filterId: getString(payload.filter_id) || globalThis.crypto.randomUUID(),
    type,
    label: getString(payload.label) || 'Filter',
    enabled: payload.enabled !== false,
    logic: payload.logic === 'OR' ? 'OR' : 'AND',
    inverted: payload.inverted === true,
    color: payload.color ?? null,
    depthFrom: payload.depth_from,
    depthTo: payload.depth_to,
    formationNames: payload.formation_names,
    clusterCurveId: payload.cluster_curve_id,
    clusterIds: payload.cluster_ids,
    expressionCurveId: payload.expression_curve_id,
    expressionCurveName: payload.expression_curve_name,
    conditions: payload.conditions,
    wellIds: payload.well_ids,
  }
}

export function normalizeTrendline(payload: CrossplotTrendlinePayload | undefined): CrossplotTrendline | null {
  const trendlineId = getString(payload?.trendline_id)
  const type = getString(payload?.type)
  if (!trendlineId || !type) return null
  return {
    trendlineId,
    label: getString(payload?.label) || type,
    type,
    degree: payload?.degree,
    applyTo: getString(payload?.apply_to) || 'all',
    visible: payload?.visible !== false,
    color: getString(payload?.color) || 'var(--color-warning)',
    r2: payload?.r2,
    rmse: payload?.rmse,
    cvR2Mean: payload?.cv_r2_mean ?? null,
    equationStr: getString(payload?.equation_str) || undefined,
    curvePoints: payload?.curve_points,
    ciUpper: payload?.ci_upper ?? undefined,
    ciLower: payload?.ci_lower ?? undefined,
    workflowInstanceId: getNullableString(payload?.workflow_instance_id),
  }
}

export function mergeDatasets(current: CrossplotDataset[], incoming: CrossplotDataset[]) {
  const next = new Map(current.map((dataset) => [dataset.selectionId, dataset]))
  incoming.forEach((dataset) => next.set(dataset.selectionId, dataset))
  return [...next.values()]
}

export function getTargetChartId(params: Record<string, unknown>) {
  const chartId = getString(params.chart_id)
  return chartId || useCrossplotStore.getState().activeChartId
}

export function needsFetch(params: Record<string, unknown>) {
  return 'x_curve' in params || 'y_curve' in params || 'color_curve' in params || 'datasets' in params || 'interval_mode' in params || 'zone_dataset_name' in params || 'zone_names' in params
}

export function getNullableNumber(value: unknown) {
  return typeof value === 'number' ? value : null
}

export function getNullableString(value: unknown) {
  return typeof value === 'string' && value ? value : null
}

export function getString(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function normalizeAxis(payload: CrossplotAxisPayload) {
  const curveId = getString(payload?.curve_id)
  const curveName = getString(payload?.curve_name)
  return curveId && curveName ? { curveId, curveName } : null
}

function resolveWellName(wellId: string) {
  return useProjectStore.getState().wells.find((well) => well.well_id === wellId)?.well_name || wellId
}

function resolveDatasetName(wellId: string, datasetId: string | null) {
  if (!datasetId) return 'All datasets'
  const well = useProjectStore.getState().wells.find((item) => item.well_id === wellId)
  return well?.datasets.find((dataset) => dataset.id === datasetId)?.name || datasetId
}

function resolveColorForWell(wellId: string) {
  const chartId = useCrossplotStore.getState().activeChartId
  const current = useCrossplotStore.getState().charts.find((chart) => chart.chartId === chartId)
  return current?.datasets.find((dataset) => dataset.wellId === wellId)?.color || ''
}

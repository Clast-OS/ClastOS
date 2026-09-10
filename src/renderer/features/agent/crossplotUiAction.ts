import { useAppStore } from '../../shared/stores/appStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useCrossplotStore } from '../crossplot/crossplotStore'
import type { CrossplotConfig, CrossplotDataset, CrossplotUserNodeEndpointHandle } from '../crossplot/types'
import { commitUserNodeCrossplotEndpoints, syncUserNodeCrossplotEndpointParams } from '../user-nodes/userNodeCrossplot'
import type { AgentUiAction } from './types'
import {
  applyAxisUpdate,
  createChartConfig,
  getNullableNumber,
  getNullableString,
  getString,
  getTargetChartId,
  mergeDatasets,
  needsFetch,
  normalizeDataset,
  normalizeFilter,
  normalizeTrendline,
} from './crossplotUiActionSupport'

const DUPLICATE_OPEN_WINDOW_MS = 5_000

let lastOpenedCrossplot:
  | { at: number; chartId: string; signature: string }
  | null = null

export async function dispatchCrossplotUiAction(action: AgentUiAction): Promise<boolean> {
  if (action.action === 'open_crossplot') return openCrossplot(action.params)
  if (action.action === 'update_crossplot') return updateCrossplot(action.params)
  if (action.action === 'add_crossplot_filter') return addCrossplotFilter(action.params)
  if (action.action === 'clear_crossplot_filters') return clearCrossplotFilters(action.params)
  if (action.action === 'add_crossplot_trendline') return addCrossplotTrendline(action.params)
  if (action.action === 'update_crossplot_endpoint') return updateCrossplotEndpoint(action.params)
  return false
}

function openCrossplot(params: Record<string, unknown>): boolean {
  const chartName = getString(params.chart_name) || 'Crossplot'
  const config = createChartConfig(chartName, params)
  const signature = crossplotOpenSignature(config)
  const now = Date.now()
  const { activeChartId, charts } = useCrossplotStore.getState()
  const activeChart = charts.find((chart) => chart.chartId === activeChartId) ?? null
  useAppStore.getState().setCurrentView('analysis')
  if (
    activeChart &&
    lastOpenedCrossplot &&
    lastOpenedCrossplot.signature === signature &&
    lastOpenedCrossplot.chartId === activeChart.chartId &&
    now - lastOpenedCrossplot.at <= DUPLICATE_OPEN_WINDOW_MS &&
    crossplotOpenSignature(activeChart) === signature
  ) {
    useCrossplotStore.getState().updateChart(activeChart.chartId, config)
    useCrossplotStore.getState().setActiveChart(activeChart.chartId)
    void useCrossplotStore.getState().fetchData(activeChart.chartId)
    lastOpenedCrossplot = { at: now, chartId: activeChart.chartId, signature }
    return true
  }
  useWorkspaceStore.getState().openPlotInWorkspace('crossplot', { name: chartName })
  const chartId = useCrossplotStore.getState().addChart(config)
  useCrossplotStore.getState().setActiveChart(chartId)
  void useCrossplotStore.getState().fetchData(chartId)
  lastOpenedCrossplot = { at: now, chartId, signature }
  return true
}

function updateCrossplot(params: Record<string, unknown>): boolean {
  const chartId = getTargetChartId(params)
  const current = chartId ? useCrossplotStore.getState().charts.find((chart) => chart.chartId === chartId) : null
  if (!chartId || !current) return false
  const updates: Partial<CrossplotConfig> = {}
  applyAxisUpdate(updates, 'x', params.x_curve as Parameters<typeof applyAxisUpdate>[2])
  applyAxisUpdate(updates, 'y', params.y_curve as Parameters<typeof applyAxisUpdate>[2])
  if ('color_curve' in params) updates.colorCurve = normalizeColorCurve(params.color_curve)
  if (typeof params.color_by === 'string') updates.colorBy = params.color_by as CrossplotConfig['colorBy']
  if (Array.isArray(params.datasets)) updates.datasets = normalizeDatasets(params.datasets, current.datasets, params.dataset_mode === 'append')
  if (typeof params.interval_mode === 'string') updates.intervalMode = params.interval_mode as CrossplotConfig['intervalMode']
  if ('zone_dataset_name' in params) updates.zoneDatasetName = getNullableString(params.zone_dataset_name)
  if (Array.isArray(params.zone_names)) updates.zoneNames = params.zone_names.filter((value): value is string => typeof value === 'string')
  if (typeof params.show_mineral_lines === 'boolean') updates.showMineralLines = params.show_mineral_lines
  if (typeof params.show_x_hist === 'boolean') updates.showXHist = params.show_x_hist
  if (typeof params.show_y_hist === 'boolean') updates.showYHist = params.show_y_hist
  if (typeof params.point_size === 'number') updates.pointSize = params.point_size
  if (typeof params.point_shape === 'string') updates.pointShape = params.point_shape
  if (typeof params.filtered_opacity === 'number') updates.filteredOpacity = params.filtered_opacity
  if (typeof params.point_border_width === 'number') updates.pointBorderWidth = params.point_border_width
  if (typeof params.point_border_color === 'string') updates.pointBorderColor = params.point_border_color
  if (typeof params.x_log === 'boolean') updates.xLog = params.x_log
  if (typeof params.y_log === 'boolean') updates.yLog = params.y_log
  if (typeof params.x_reversed === 'boolean') updates.xReversed = params.x_reversed
  if (typeof params.y_reversed === 'boolean') updates.yReversed = params.y_reversed
  if ('x_min' in params) updates.xMin = getNullableNumber(params.x_min)
  if ('x_max' in params) updates.xMax = getNullableNumber(params.x_max)
  if ('y_min' in params) updates.yMin = getNullableNumber(params.y_min)
  if ('y_max' in params) updates.yMax = getNullableNumber(params.y_max)
  useCrossplotStore.getState().updateChart(chartId, updates)
  if (typeof params.selection_tool === 'string') {
    useCrossplotStore.getState().setSelectionTool(params.selection_tool as 'pan' | 'box' | 'brush' | 'polygon' | 'lasso')
  }
  if (needsFetch(params)) void useCrossplotStore.getState().fetchData(chartId)
  return true
}

function addCrossplotFilter(params: Record<string, unknown>): boolean {
  const chartId = getTargetChartId(params)
  const filter = normalizeFilter(params.filter as Parameters<typeof normalizeFilter>[0])
  if (!chartId || !filter) return false
  useCrossplotStore.getState().addFilter(chartId, filter)
  return true
}

function clearCrossplotFilters(params: Record<string, unknown>): boolean {
  const chartId = getTargetChartId(params)
  if (!chartId) return false
  useCrossplotStore.getState().updateChart(chartId, { filters: [] })
  void useCrossplotStore.getState().fetchData(chartId, { silent: true })
  return true
}

function addCrossplotTrendline(params: Record<string, unknown>): boolean {
  const chartId = getTargetChartId(params)
  const trendline = normalizeTrendline(params.trendline as Parameters<typeof normalizeTrendline>[0])
  if (!chartId || !trendline) return false
  useCrossplotStore.getState().addTrendline(chartId, trendline)
  return true
}

function updateCrossplotEndpoint(params: Record<string, unknown>): boolean {
  const chartId = getTargetChartId(params)
  const current = chartId ? useCrossplotStore.getState().charts.find((chart) => chart.chartId === chartId) : null
  if (!chartId || !current?.userNodeEndpointLines?.length) return false
  const inputTerm = getString(params.input_term)
  const endpointTerm = getString(params.endpoint_term)
  const value = getNullableNumber(params.value)
  if (!inputTerm || !endpointTerm || value == null) return false
  let changed = false
  const nextLines = current.userNodeEndpointLines.map((line) => ({
    ...line,
    points: line.points.map((point) => {
      const updateX = endpointHandleMatches(point.xHandle, inputTerm, endpointTerm, point.id, point.label)
      const updateY = endpointHandleMatches(point.yHandle, inputTerm, endpointTerm, point.id, point.label)
      changed = changed || updateX || updateY
      return {
        ...point,
        ...(updateX ? { x: value } : {}),
        ...(updateY ? { y: value } : {}),
      }
    }),
  }))
  if (!changed) return false
  const next = { ...current, userNodeEndpointLines: nextLines }
  useCrossplotStore.getState().updateChart(chartId, { userNodeEndpointLines: nextLines })
  syncUserNodeCrossplotEndpointParams(next)
  if (params.commit !== false) void commitUserNodeCrossplotEndpoints(next).catch((err) => console.error('[crossplot] endpoint commit failed', err))
  return true
}

function endpointHandleMatches(
  handle: CrossplotUserNodeEndpointHandle,
  inputTerm: string,
  endpointTerm: string,
  pointId: string,
  pointLabel: string,
) {
  const inputNeedles = tokens(inputTerm)
  const endpointNeedles = tokens(endpointTerm)
  if (inputNeedles.length === 0 || endpointNeedles.length === 0) return false
  const inputHaystack = tokens(`${handle.inputId} ${handle.paramId} ${handle.label}`)
  const endpointHaystack = tokens(`${handle.paramId} ${handle.label} ${pointId} ${pointLabel}`)
  return includesAll(inputHaystack, inputNeedles) && includesAll(endpointHaystack, endpointNeedles)
}

function includesAll(haystack: string[], needles: string[]) {
  return needles.every((needle) => haystack.some((token) => token.includes(needle) || needle.includes(token)))
}

function tokens(value: string) {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
}

function normalizeColorCurve(payload: unknown) {
  const curve = payload as { curve_id?: string; curve_name?: string } | null | undefined
  const curveId = getString(curve?.curve_id)
  const curveName = getString(curve?.curve_name)
  return curveId && curveName ? { curveId, curveName } : null
}

function normalizeDatasets(value: unknown[], current: CrossplotDataset[], append: boolean) {
  const incoming = value.map((dataset) => normalizeDataset(dataset as Parameters<typeof normalizeDataset>[0])).filter(Boolean) as CrossplotDataset[]
  return append ? mergeDatasets(current, incoming) : incoming
}

function crossplotOpenSignature(chart: Omit<CrossplotConfig, 'chartId'> | CrossplotConfig) {
  return JSON.stringify({
    chartName: chart.name,
    colorBy: chart.colorBy,
    colorCurve: chart.colorCurve ? { curveId: chart.colorCurve.curveId, curveName: chart.colorCurve.curveName } : null,
    datasets: [...chart.datasets]
      .map((dataset) => ({
        datasetId: dataset.datasetId,
        datasetName: dataset.datasetName,
        selectionId: dataset.selectionId,
        visible: dataset.visible,
        wellId: dataset.wellId,
        wellName: dataset.wellName,
      }))
      .sort((left, right) => left.selectionId.localeCompare(right.selectionId)),
    intervalMode: chart.intervalMode ?? 'full',
    showMineralLines: chart.showMineralLines,
    showXHist: chart.showXHist,
    showYHist: chart.showYHist,
    xCurve: chart.xCurve ? { curveId: chart.xCurve.curveId, curveName: chart.xCurve.curveName } : null,
    yCurve: chart.yCurve ? { curveId: chart.yCurve.curveId, curveName: chart.yCurve.curveName } : null,
    zoneDatasetName: chart.zoneDatasetName ?? null,
    zoneNames: [...(chart.zoneNames ?? [])],
  })
}

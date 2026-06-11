import { useProjectStore } from '../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { crossplotDatasetSelectionId } from '../crossplot/crossplotDatasetSelectionId'
import { useCrossplotStore } from '../crossplot/crossplotStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../crossplot/crossplotStore.defaults'
import { resolveCrossplotWellColor } from '../crossplot/resolveCrossplotWellColor'
import type { CrossplotConfig, CrossplotDataset, CrossplotUserNodeEndpointBinding, CrossplotUserNodeEndpointLine } from '../crossplot/types'
import { useWorkflowStore } from '../workflow/store'
import { runAndPersistUserNode, runScopedAndPersistUserNode } from './api'
import type { UserNodeRecord, UserNodeRunResult } from './types'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'

type LaunchMode = 'direct' | 'scoped'
type AxisPlan = {
  input: UserNodeCrossplotLaunchRequest['node']['inputs'][number]
  rows: Record<string, unknown>[]
  params: UserNodeCrossplotLaunchRequest['node']['params']
}
type ScopedEndpointRow = {
  key: string
  wellId: string
  wellName: string
  zoneName: string
  color: string
  rowOverride: Record<string, unknown> | null
}

export interface UserNodeCrossplotLaunchRequest {
  mode: LaunchMode
  node: Pick<UserNodeRecord, 'id' | 'name' | 'inputs' | 'outputs' | 'params'>
  result: UserNodeRunResult
  params: Record<string, unknown>
  inputs?: Record<string, unknown>
  scope?: unknown
  outputConfig?: Record<string, unknown>
  curveName?: string | null
  writeEnabled?: boolean
  workflowId?: string | null
  workflowNodeId?: string | null
  reuseDocumentId?: string | null
}

const DEFAULT_OUTPUT_CONFIG = { target: 'parent', suffix: '', onConflict: 'overwrite' }

export async function launchUserNodeCrossplots(request: UserNodeCrossplotLaunchRequest) {
  const plan = crossplotPlan(request)
  if (!plan) throw new Error('Crossplot endpoint adjustment needs two curve inputs with input-scoped numeric endpoint parameters.')
  const name = `${request.node.name} • Endpoint Crossplot`
  return upsertCrossplotDocument(request.reuseDocumentId ?? null, name, crossplotDocumentConfig(plan.chart))
}

export async function commitUserNodeCrossplotEndpoints(chart: CrossplotConfig) {
  const binding = chart.userNodeEndpointBinding
  if (!binding || !chart.userNodeEndpointLines?.length) return
  const params = syncUserNodeCrossplotEndpointParams(chart)
  const result = binding.mode === 'scoped'
    ? await runScopedAndPersistUserNode(binding.nodeId, { scope: binding.scope, params, outputConfig: binding.outputConfig, curveName: binding.curveName, writeEnabled: binding.writeEnabled })
    : await runAndPersistUserNode(binding.nodeId, { inputs: binding.inputs, params, outputConfig: binding.outputConfig, curveName: binding.curveName, writeEnabled: binding.writeEnabled })
  refreshProjectBrowserAfterUserNodePersist(result)
  if (result.status === 'done') {
    syncWorkflowNodeResult(binding, result)
    return
  }
  throw new Error(result.traceback ?? result.validation_errors[0] ?? 'Could not update the user node output curve.')
}

export function syncUserNodeCrossplotEndpointParams(chart: CrossplotConfig) {
  const binding = chart.userNodeEndpointBinding
  if (!binding) return {}
  const lines = chart.userNodeEndpointLines ?? []
  const patch = endpointPatch(lines.slice(0, 1))
  const rowKeys = binding.scopedRowKeys ?? []
  if (binding.mode !== 'scoped' || rowKeys.length === 0) {
    const params = { ...binding.params, ...endpointPatch(lines) }
    syncWorkflowNodeParams(binding, params)
    return params
  }
  const endpoint_overrides = isObject(binding.params.endpoint_overrides) ? { ...binding.params.endpoint_overrides } : {}
  lines.forEach((line) => {
    const targetRowKeys = line.scopedRowKey ? [line.scopedRowKey] : (lines.length === 1 ? rowKeys : [])
    targetRowKeys.forEach((rowKey) => {
      const current = isObject(endpoint_overrides[rowKey]) ? endpoint_overrides[rowKey] : {}
      endpoint_overrides[rowKey] = { ...current, ...endpointPatchForLine(line) }
    })
  })
  const params = { ...binding.params, ...patch, endpoint_overrides }
  syncWorkflowNodeParams(binding, params)
  return params
}

function crossplotPlan(request: UserNodeCrossplotLaunchRequest) {
  const curveInputs = request.node.inputs.filter((input) => input.type === 'Curve')
  const axes = curveInputs
    .map((input) => ({ input, rows: inputRows(request, input), params: endpointParamsForInput(request, input.id) }))
    .filter((axis) => axis.rows.length > 0 && axis.params.length > 0)
    .slice(0, 2)
  if (axes.length < 2) return null
  const xCurve = firstCurve(axes[0].rows)
  const yCurve = firstCurve(axes[1].rows)
  if (!xCurve || !yCurve) return null
  const datasets = datasetSelections([...axes[0].rows, ...axes[1].rows])
  if (datasets.length === 0) return null
  const chart = {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart(`${request.node.name} Endpoints`),
    xCurve: { curveId: xCurve.curve_id, curveName: xCurve.curve_name },
    yCurve: { curveId: yCurve.curve_id, curveName: yCurve.curve_name },
    datasets,
    showMineralLines: false,
    userNodeEndpointLines: endpointLines(axes[0], axes[1], request),
    userNodeEndpointBinding: binding(request, [...axes[0].rows, ...axes[1].rows]),
  } satisfies CrossplotConfig
  return { chart }
}

function endpointLines(
  xAxis: AxisPlan,
  yAxis: AxisPlan,
  request: UserNodeCrossplotLaunchRequest,
): CrossplotUserNodeEndpointLine[] {
  return endpointRows([...xAxis.rows, ...yAxis.rows], request.params).flatMap((row) => {
    const pairs = pairEndpointParams(xAxis, yAxis, request.params, row.rowOverride)
    if (pairs.length === 0) return []
    return [{
      id: `${xAxis.input.id}:${yAxis.input.id}:${row.key}`,
      label: `${row.wellName} / ${row.zoneName}`,
      color: row.color,
      scopedRowKey: row.key,
      points: pairs,
    } satisfies CrossplotUserNodeEndpointLine]
  })
}

function pairEndpointParams(
  xAxis: AxisPlan,
  yAxis: AxisPlan,
  params: Record<string, unknown>,
  rowOverride: Record<string, unknown> | null = null,
) {
  const used = new Set<string>()
  return xAxis.params.flatMap((xParam, index) => {
    const xKey = endpointKey(xParam, xAxis.input.label)
    const yParam = yAxis.params.find((candidate) => !used.has(candidate.id) && endpointKey(candidate, yAxis.input.label) === xKey) ?? yAxis.params.find((candidate) => !used.has(candidate.id))
    if (!yParam) return []
    used.add(yParam.id)
    const x = paramValue(params, xParam, rowOverride)
    const y = paramValue(params, yParam, rowOverride)
    if (x == null || y == null) return []
    const label = xParam.endpoint || yParam.endpoint || `${index + 1}`
    return [{
      id: `${xParam.id}:${yParam.id}`,
      label,
      x,
      y,
      xHandle: handle('x', xParam, label),
      yHandle: handle('y', yParam, label),
    }]
  })
}

function endpointRows(rows: Record<string, unknown>[], params: Record<string, unknown>): ScopedEndpointRow[] {
  const overrides = isObject(params.endpoint_overrides) ? params.endpoint_overrides : {}
  const datasets = datasetSelections(rows)
  const byKey = new Map<string, ScopedEndpointRow>()
  rows.forEach((row) => {
    const wellId = stringFromUnknown(row.well_id)
    if (!wellId) return
    const wellName = stringFromUnknown(row.well_name) ?? resolveWellName(wellId)
    const datasetColor = datasets.find((dataset) => dataset.wellId === wellId)?.color ?? '#06B6D4'
    const zones = Array.isArray(row.zones) && row.zones.length > 0 ? row.zones : [{ zone_id: 'full', zone_name: 'Full interval' }]
    zones.forEach((zone) => {
      if (!isObject(zone)) return
      const zoneId = stringFromUnknown(zone.zone_id) ?? 'full'
      const key = `${wellId}:${zoneId}`
      if (byKey.has(key)) return
      byKey.set(key, {
        key,
        wellId,
        wellName,
        zoneName: stringFromUnknown(zone.zone_name) ?? 'Full interval',
        color: datasetColor,
        rowOverride: isObject(overrides[key]) ? overrides[key] : null,
      })
    })
  })
  if (byKey.size > 0) return Array.from(byKey.values())
  return [{ key: 'default:full', wellId: 'default', wellName: 'Default', zoneName: 'All rows', color: '#06B6D4', rowOverride: null }]
}

function handle(axis: 'x' | 'y', param: UserNodeCrossplotLaunchRequest['node']['params'][number], label: string) {
  return { id: `${axis}:${param.id}`, axis, inputId: inputId(param.scope), paramId: param.id, sourceId: `${param.id}_source`, manualId: `${param.id}_manual`, label: param.label || label }
}

function endpointPatch(lines: CrossplotUserNodeEndpointLine[]) {
  return lines.flatMap((line) => line.points).reduce<Record<string, unknown>>((acc, point) => ({
    ...acc,
    [point.xHandle.paramId]: point.x,
    [point.xHandle.sourceId]: 'manual',
    [point.xHandle.manualId]: point.x,
    [point.yHandle.paramId]: point.y,
    [point.yHandle.sourceId]: 'manual',
    [point.yHandle.manualId]: point.y,
  }), {})
}

function endpointPatchForLine(line: CrossplotUserNodeEndpointLine) {
  return endpointPatch([line])
}

function endpointParamsForInput(request: UserNodeCrossplotLaunchRequest, inputIdValue: string) {
  const input = request.node.inputs.find((item) => item.id === inputIdValue)
  return request.node.params.filter((param) => param.type === 'number' && matchesInputParam(param, inputIdValue, input?.label ?? inputIdValue))
}

function matchesInputParam(
  param: UserNodeCrossplotLaunchRequest['node']['params'][number],
  inputIdValue: string,
  inputLabel: string,
) {
  if (param.scope === `input:${inputIdValue}`) return true
  const paramTokens = tokens(`${param.id} ${param.label}`)
  const inputTokens = tokens(`${inputIdValue} ${inputLabel}`)
  return inputTokens.some((token) => paramTokens.includes(token))
}

function endpointKey(param: UserNodeCrossplotLaunchRequest['node']['params'][number], inputLabel: string) {
  const inputWords = tokens(inputLabel)
  const normalized = param.label
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !inputWords.includes(word) && !['x', 'y', 'axis', 'curve'].includes(word))
    .join(' ')
  return param.endpoint || normalized || param.id
}

function tokens(value: string) {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
}

function paramValue(
  params: Record<string, unknown>,
  param: UserNodeCrossplotLaunchRequest['node']['params'][number],
  rowOverride: Record<string, unknown> | null = null,
) {
  return numberFromUnknown(rowOverride?.[param.id])
    ?? numberFromUnknown(rowOverride?.[`${param.id}_manual`])
    ?? numberFromUnknown(params[param.id])
    ?? numberFromUnknown(params[`${param.id}_manual`])
    ?? numberFromUnknown(param.default)
}

function inputRows(request: UserNodeCrossplotLaunchRequest, input: UserNodeCrossplotLaunchRequest['node']['inputs'][number]) {
  const rows = readScopedRows(request.scope).filter((row) => matchesInput(row, input))
  if (rows.length > 0) return rows
  const direct = readCurveInput((request.inputs ?? {})[input.id])
  return direct ? [direct] : []
}

function firstCurve(rows: Record<string, unknown>[]) {
  const row = rows.find((item) => typeof item.curve_id === 'string' && typeof item.curve_name === 'string')
  return row ? { curve_id: String(row.curve_id), curve_name: String(row.curve_name) } : null
}

function datasetSelections(rows: Record<string, unknown>[]) {
  const selections: CrossplotDataset[] = []
  rows.forEach((row) => {
    const wellId = stringFromUnknown(row.well_id)
    if (!wellId) return
    const datasetId = stringFromUnknown(row.dataset_id)
    const base = { wellId, datasetId }
    const selectionId = crossplotDatasetSelectionId(base)
    if (selections.some((item) => item.selectionId === selectionId)) return
    selections.push({ selectionId, wellId, wellName: stringFromUnknown(row.well_name) || resolveWellName(wellId), datasetId, datasetName: stringFromUnknown(row.dataset_name) || resolveDatasetName(wellId, datasetId), color: resolveCrossplotWellColor(selections, wellId), visible: true })
  })
  return selections
}

function binding(request: UserNodeCrossplotLaunchRequest, rows: Record<string, unknown>[]): CrossplotUserNodeEndpointBinding {
  return {
    mode: request.mode,
    nodeId: request.node.id,
    params: { ...request.params },
    inputs: { ...(request.inputs ?? {}) },
    scope: request.scope ?? null,
    outputConfig: { ...(request.outputConfig ?? DEFAULT_OUTPUT_CONFIG) },
    curveName: request.curveName ?? request.node.outputs.find((output) => output.type === 'Curve')?.label ?? null,
    writeEnabled: request.writeEnabled ?? true,
    workflowId: request.workflowId ?? null,
    workflowNodeId: request.workflowNodeId ?? null,
    scopedRowKeys: scopedRowKeys(rows),
  }
}

function scopedRowKeys(rows: Record<string, unknown>[]) {
  const keys = new Set<string>()
  rows.forEach((row) => {
    const wellId = stringFromUnknown(row.well_id)
    if (!wellId) return
    const zones = Array.isArray(row.zones) ? row.zones : []
    if (zones.length === 0) return void keys.add(`${wellId}:full`)
    zones.forEach((zone) => { if (isObject(zone)) keys.add(`${wellId}:${stringFromUnknown(zone.zone_id) ?? 'full'}`) })
  })
  return Array.from(keys)
}

function syncWorkflowNodeParams(binding: CrossplotUserNodeEndpointBinding, params: Record<string, unknown>) {
  if (!binding.workflowId || !binding.workflowNodeId) return
  const store = useWorkflowStore.getState()
  const node = store.getNode(binding.workflowId, binding.workflowNodeId)
  if (!node || JSON.stringify(node.config.params ?? {}) === JSON.stringify(params)) return
  store.updateNodeConfig(binding.workflowId, binding.workflowNodeId, { ...node.config, params })
}

function syncWorkflowNodeResult(binding: CrossplotUserNodeEndpointBinding, result: UserNodeRunResult) {
  if (!binding.workflowId || !binding.workflowNodeId) return
  const store = useWorkflowStore.getState()
  if (!store.getNode(binding.workflowId, binding.workflowNodeId)) return
  const summary = typeof result.outputs === 'object' && result.outputs ? result.outputs.summary : null
  store.applyNodeExecutionResult(binding.workflowId, binding.workflowNodeId, { result, summary: summary ?? { persisted_outputs: result.persisted_outputs } })
}

function matchesInput(row: Record<string, unknown>, input: UserNodeCrossplotLaunchRequest['node']['inputs'][number]) {
  const requirements = input.requirements
  if (requirements.measurements.length > 0 && typeof row.measurement === 'string' && !requirements.measurements.includes(row.measurement)) return false
  if (requirements.curve_names.length > 0 && typeof row.curve_name === 'string' && !requirements.curve_names.includes(row.curve_name)) return false
  if (requirements.dataset_types.length > 0 && typeof row.dataset_type === 'string' && !requirements.dataset_types.includes(row.dataset_type)) return false
  return true
}

function readScopedRows(scope: unknown) {
  return isObject(scope) && Array.isArray(scope.resolved) ? scope.resolved.filter((item): item is Record<string, unknown> => isObject(item)) : []
}

function readCurveInput(value: unknown) {
  return isObject(value) && typeof value.curve_id === 'string'
    ? { curve_id: value.curve_id, curve_name: stringFromUnknown(value.curve_name) ?? value.curve_id, well_id: stringFromUnknown(value.well_id), well_name: stringFromUnknown(value.well_name), dataset_id: stringFromUnknown(value.dataset_id), dataset_name: stringFromUnknown(value.dataset_name) }
    : null
}

function resolveWellName(wellId: string) {
  return useProjectStore.getState().wells.find((well) => well.well_id === wellId)?.well_name || wellId
}

function resolveDatasetName(wellId: string, datasetId: string | null) {
  if (!datasetId) return 'All datasets'
  const well = useProjectStore.getState().wells.find((item) => item.well_id === wellId)
  return well?.datasets.find((dataset) => dataset.id === datasetId)?.name || datasetId
}

function crossplotDocumentConfig(chart: CrossplotConfig) {
  return {
    charts: [chart],
    activeChartId: chart.chartId,
    selectionTool: 'pan' as const,
    selectionColor: 'var(--color-error)',
    selectionAction: 'add' as const,
  }
}

function upsertCrossplotDocument(documentId: string | null, name: string, config: ReturnType<typeof crossplotDocumentConfig>) {
  const workspace = useWorkspaceStore.getState()
  const plotInstances = usePlotInstanceStore.getState()
  if (documentId && workspace.updatePlotInWorkspace(documentId, { name, config })) {
    plotInstances.initInstance(documentId, 'crossplot', config)
    plotInstances.updateInstance(documentId, { chartId: config.activeChartId, activeChartTab: 0, config })
    useCrossplotStore.setState((state) => ({
      ...state,
      charts: config.charts,
      activeChartId: config.activeChartId,
      selectionTool: config.selectionTool,
      selectionColor: config.selectionColor,
      selectionAction: config.selectionAction,
      crossplotData: new Map(),
      crossplotLoading: {},
      crossplotError: {},
      distributionStats: new Map(),
    }))
    void useCrossplotStore.getState().fetchData(config.activeChartId, { silent: true })
    return documentId
  }
  const nextDocumentId = workspace.openPlotInWorkspace('crossplot', { name, config })
  if (!nextDocumentId) return config.activeChartId
  plotInstances.initInstance(nextDocumentId, 'crossplot', config)
  plotInstances.updateInstance(nextDocumentId, { chartId: config.activeChartId, activeChartTab: 0, config })
  return nextDocumentId
}

function inputId(scope: string | null | undefined) {
  return scope?.startsWith('input:') ? scope.slice(6) : ''
}

function numberFromUnknown(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function stringFromUnknown(value: unknown) {
  return typeof value === 'string' && value ? value : null
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value != null
}

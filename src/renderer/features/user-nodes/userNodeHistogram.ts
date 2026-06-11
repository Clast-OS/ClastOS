import { useProjectStore } from '../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { crossplotDatasetSelectionId } from '../crossplot/crossplotDatasetSelectionId'
import { resolveCrossplotWellColor } from '../crossplot/resolveCrossplotWellColor'
import { useHistogramStore } from '../histogram/histogramStore'
import type { CrossplotDataset } from '../crossplot/types'
import type { HistogramConfig, HistogramEndpointMarker, HistogramUserNodeEndpointBinding } from '../histogram/types'
import { runAndPersistUserNode, runScopedAndPersistUserNode } from './api'
import type { UserNodeRecord, UserNodeRunResult } from './types'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'
import { useWorkflowStore } from '../workflow/store'

type LaunchMode = 'direct' | 'scoped'
type ScopedMarkerRow = {
  key: string
  wellId: string
  wellName: string
  zoneName: string
  color: string
  rowOverride: Record<string, unknown> | null
}

export interface UserNodeHistogramLaunchRequest {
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
  reuseDocumentIds?: string[]
}

const DEFAULT_OUTPUT_CONFIG = { target: 'parent', suffix: '', onConflict: 'overwrite' }
const MARKER_COLORS = ['#06B6D4', '#F97316', '#22C55E', '#EAB308', '#F43F5E']

export async function launchUserNodeHistograms(request: UserNodeHistogramLaunchRequest) {
  const plans = histogramPlans(request)
  if (plans.length === 0) throw new Error('No input-scoped numeric parameters are available for Histogram adjustment.')
  return plans.flatMap((plan, index) => {
    const name = `${request.node.name} • ${plan.input.label} Histogram`
    const documentId = upsertHistogramDocument(request.reuseDocumentIds?.[index] ?? null, name, plan.config)
    return documentId ? [documentId] : []
  })
}

export async function commitUserNodeHistogramMarkers(config: HistogramConfig) {
  const binding = config.userNodeEndpointBinding
  const markers = config.userNodeEndpointMarkers ?? []
  if (!binding || markers.length === 0) return
  const params = syncUserNodeHistogramEndpointParams(config)
  const result = binding.mode === 'scoped'
    ? await runScopedAndPersistUserNode(binding.nodeId, {
      scope: binding.scope,
      params,
      outputConfig: binding.outputConfig,
      curveName: binding.curveName,
      writeEnabled: binding.writeEnabled,
    })
    : await runAndPersistUserNode(binding.nodeId, {
      inputs: binding.inputs,
      params,
      outputConfig: binding.outputConfig,
      curveName: binding.curveName,
      writeEnabled: binding.writeEnabled,
    })
  refreshProjectBrowserAfterUserNodePersist(result)
  if (result.status === 'done') {
    syncWorkflowNodeResult(binding, result)
    return
  }
  throw new Error(result.traceback ?? result.validation_errors[0] ?? 'Could not update the user node output curve.')
}

export function syncUserNodeHistogramEndpointParams(config: HistogramConfig) {
  const binding = config.userNodeEndpointBinding
  const markers = config.userNodeEndpointMarkers ?? []
  if (!binding) return {}
  const params = endpointParams(binding, markers)
  syncWorkflowNodeParams(binding, params)
  return params
}

function endpointParams(binding: HistogramUserNodeEndpointBinding, markers: HistogramEndpointMarker[]) {
  const patch = endpointPatch(markers.filter((marker, index, all) => all.findIndex((item) => item.paramId === marker.paramId) === index))
  const rowKeys = binding.scopedRowKeys ?? []
  if (binding.mode !== 'scoped' || rowKeys.length === 0) return { ...binding.params, ...endpointPatch(markers) }
  const endpoint_overrides = isObject(binding.params.endpoint_overrides) ? { ...binding.params.endpoint_overrides } : {}
  markers.forEach((marker) => {
    const targetRowKeys = marker.scopedRowKey ? [marker.scopedRowKey] : rowKeys
    targetRowKeys.forEach((rowKey) => {
      const current = isObject(endpoint_overrides[rowKey]) ? endpoint_overrides[rowKey] : {}
      endpoint_overrides[rowKey] = { ...current, ...endpointPatch([marker]) }
    })
  })
  return { ...binding.params, ...patch, endpoint_overrides }
}

function endpointPatch(markers: HistogramEndpointMarker[]) {
  return markers.reduce<Record<string, unknown>>((acc, marker) => ({
    ...acc,
    [marker.paramId]: marker.value,
    [marker.sourceId]: 'manual',
    [marker.manualId]: marker.value,
  }), {})
}

function histogramPlans(request: UserNodeHistogramLaunchRequest) {
  const curveInputs = request.node.inputs.filter((input) => input.type === 'Curve')
  return curveInputs.flatMap((input) => {
    const rows = inputRows(request, input)
    if (rows.length === 0) return []
    const params = endpointParamsForInput(request, input.id)
    const markerRows = scopedMarkerRows(rows, request.params)
    const markers = markerRows.flatMap((row) => params.flatMap((param, index) => {
      const value = paramValue(request.params, param, row.rowOverride)
      return value == null ? [] : [{
        id: `${input.id}:${row.key}:${param.id}`,
        label: `${row.wellName} / ${row.zoneName} / ${param.label || param.id}`,
        paramId: param.id,
        sourceId: `${param.id}_source`,
        manualId: `${param.id}_manual`,
        value,
        color: row.color || MARKER_COLORS[index % MARKER_COLORS.length] || '#06B6D4',
        scopedRowKey: row.key,
      } satisfies HistogramEndpointMarker]
    }))
    if (markers.length === 0) return []
    const firstCurve = rows.find((row) => typeof row.curve_id === 'string' && typeof row.curve_name === 'string')
    if (!firstCurve || typeof firstCurve.curve_id !== 'string' || typeof firstCurve.curve_name !== 'string') return []
    const datasets = datasetSelections(rows)
    if (datasets.length === 0) return []
    return [{
      input,
      config: {
        curve: { curveId: firstCurve.curve_id, curveName: firstCurve.curve_name },
        datasets,
        filters: [],
        intervalMode: 'full',
        zoneDatasetName: null,
        zoneNames: [],
        xMin: null,
        xMax: null,
        xLog: false,
        binCount: 50,
        normalize: 'count',
        groupMode: 'well',
        renderMode: 'bars',
        userNodeEndpointMarkers: markers,
        userNodeEndpointBinding: binding(request, rows),
      } satisfies HistogramConfig,
    }]
  })
}

function inputRows(request: UserNodeHistogramLaunchRequest, input: UserNodeHistogramLaunchRequest['node']['inputs'][number]) {
  const rows = readScopedRows(request.scope).filter((row) => matchesInput(row, input))
  if (rows.length > 0) return rows
  const direct = readCurveInput((request.inputs ?? {})[input.id])
  return direct ? [direct] : []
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
    selections.push({
      selectionId,
      wellId,
      wellName: stringFromUnknown(row.well_name) || resolveWellName(wellId),
      datasetId,
      datasetName: stringFromUnknown(row.dataset_name) || resolveDatasetName(wellId, datasetId),
      color: resolveCrossplotWellColor(selections, wellId),
      visible: true,
    })
  })
  return selections
}

function scopedMarkerRows(rows: Record<string, unknown>[], params: Record<string, unknown>): ScopedMarkerRow[] {
  const overrides = isObject(params.endpoint_overrides) ? params.endpoint_overrides : {}
  const datasets = datasetSelections(rows)
  const byKey = new Map<string, ScopedMarkerRow>()
  rows.forEach((row) => {
    const wellId = stringFromUnknown(row.well_id)
    if (!wellId) return
    const wellName = stringFromUnknown(row.well_name) ?? resolveWellName(wellId)
    const color = datasets.find((dataset) => dataset.wellId === wellId)?.color ?? '#06B6D4'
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
        color,
        rowOverride: isObject(overrides[key]) ? overrides[key] : null,
      })
    })
  })
  if (byKey.size > 0) return Array.from(byKey.values())
  return [{ key: 'default:full', wellId: 'default', wellName: 'Default', zoneName: 'All rows', color: '#06B6D4', rowOverride: null }]
}

function endpointParamsForInput(request: UserNodeHistogramLaunchRequest, inputIdValue: string) {
  const input = request.node.inputs.find((item) => item.id === inputIdValue)
  return request.node.params.filter((param) => param.type === 'number' && matchesInputParam(param, inputIdValue, input?.label ?? inputIdValue))
}

function matchesInputParam(
  param: UserNodeHistogramLaunchRequest['node']['params'][number],
  inputIdValue: string,
  inputLabel: string,
) {
  if (param.scope === `input:${inputIdValue}`) return true
  const paramTokens = tokens(`${param.id} ${param.label}`)
  const inputTokens = tokens(`${inputIdValue} ${inputLabel}`)
  return inputTokens.some((token) => paramTokens.includes(token))
}

function paramValue(
  params: Record<string, unknown>,
  param: UserNodeHistogramLaunchRequest['node']['params'][number],
  rowOverride: Record<string, unknown> | null = null,
) {
  return numberFromUnknown(rowOverride?.[param.id])
    ?? numberFromUnknown(rowOverride?.[`${param.id}_manual`])
    ?? numberFromUnknown(params[param.id])
    ?? numberFromUnknown(params[`${param.id}_manual`])
    ?? numberFromUnknown(param.default)
}

function tokens(value: string) {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
}

function binding(request: UserNodeHistogramLaunchRequest, rows: Record<string, unknown>[]): HistogramUserNodeEndpointBinding {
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
    if (zones.length === 0) {
      keys.add(`${wellId}:full`)
      return
    }
    zones.forEach((zone) => {
      if (!isObject(zone)) return
      keys.add(`${wellId}:${stringFromUnknown(zone.zone_id) ?? 'full'}`)
    })
  })
  return Array.from(keys)
}

function syncWorkflowNodeParams(binding: HistogramUserNodeEndpointBinding, params: Record<string, unknown>) {
  if (!binding.workflowId || !binding.workflowNodeId) return
  const store = useWorkflowStore.getState()
  const node = store.getNode(binding.workflowId, binding.workflowNodeId)
  if (!node || JSON.stringify(node.config.params ?? {}) === JSON.stringify(params)) return
  store.updateNodeConfig(binding.workflowId, binding.workflowNodeId, { ...node.config, params })
}

function syncWorkflowNodeResult(binding: HistogramUserNodeEndpointBinding, result: UserNodeRunResult) {
  if (!binding.workflowId || !binding.workflowNodeId) return
  const store = useWorkflowStore.getState()
  if (!store.getNode(binding.workflowId, binding.workflowNodeId)) return
  const summary = typeof result.outputs === 'object' && result.outputs ? result.outputs.summary : null
  store.applyNodeExecutionResult(binding.workflowId, binding.workflowNodeId, {
    result,
    summary: summary ?? { persisted_outputs: result.persisted_outputs },
  })
}

function matchesInput(row: Record<string, unknown>, input: UserNodeHistogramLaunchRequest['node']['inputs'][number]) {
  const requirements = input.requirements
  if (requirements.measurements.length > 0 && typeof row.measurement === 'string' && !requirements.measurements.includes(row.measurement)) return false
  if (requirements.curve_names.length > 0 && typeof row.curve_name === 'string' && !requirements.curve_names.includes(row.curve_name)) return false
  if (requirements.dataset_types.length > 0 && typeof row.dataset_type === 'string' && !requirements.dataset_types.includes(row.dataset_type)) return false
  return true
}

function readScopedRows(scope: unknown) {
  return isObject(scope) && Array.isArray(scope.resolved)
    ? scope.resolved.filter((item): item is Record<string, unknown> => isObject(item))
    : []
}

function readCurveInput(value: unknown) {
  return isObject(value) && typeof value.curve_id === 'string'
    ? {
      curve_id: value.curve_id,
      curve_name: stringFromUnknown(value.curve_name) ?? value.curve_id,
      well_id: stringFromUnknown(value.well_id),
      well_name: stringFromUnknown(value.well_name),
      dataset_id: stringFromUnknown(value.dataset_id),
      dataset_name: stringFromUnknown(value.dataset_name),
    }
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

function upsertHistogramDocument(documentId: string | null, name: string, config: HistogramConfig) {
  const workspace = useWorkspaceStore.getState()
  const plotInstances = usePlotInstanceStore.getState()
  const histogram = useHistogramStore.getState()
  if (documentId && workspace.updatePlotInWorkspace(documentId, { name, config })) {
    plotInstances.initInstance(documentId, 'histogram', config)
    plotInstances.updateInstance(documentId, { config })
    histogram.initDocument(documentId, config)
    histogram.replaceConfig(documentId, config)
    void histogram.fetchData(documentId, { silent: true })
    return documentId
  }
  const nextDocumentId = workspace.openPlotInWorkspace('histogram', { name, config })
  if (!nextDocumentId) return null
  plotInstances.initInstance(nextDocumentId, 'histogram', config)
  plotInstances.updateInstance(nextDocumentId, { config })
  return nextDocumentId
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

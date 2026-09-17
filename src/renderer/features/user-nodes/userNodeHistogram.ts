import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useHistogramStore } from '../histogram/histogramStore'
import type { HistogramConfig, HistogramEndpointMarker, HistogramUserNodeEndpointBinding } from '../histogram/types'
import { runAndPersistUserNode, runScopedAndPersistUserNode } from './api'
import type { UserNodeRecord, UserNodeRunResult } from './types'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'
import { useWorkflowStore } from '../workflow/store'
import { inputRows, datasetSelections, endpointRows as scopedMarkerRows, scopedRowKeys } from './userNodePlotRows'
import { isObject, paramValue, endpointParamsForInput } from './userNodePlotValues'

type LaunchMode = 'direct' | 'scoped'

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


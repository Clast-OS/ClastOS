import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import type { Curve, Dataset, Well } from '../../project-browser/types'
import { crossplotDatasetSelectionId } from '../../crossplot/crossplotDatasetSelectionId'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplot/crossplotStore.defaults'
import { axisDefaults } from '../../crossplot/components/panels/axisDefaults'
import { pickettOverlayFromConfig } from '../../crossplot/pickettLines'
import { resolveCrossplotWellColor } from '../../crossplot/resolveCrossplotWellColor'
import type { CrossplotConfig, CrossplotDataset } from '../../crossplot/types'
import { useWorkflowStore } from '../store'
import type { ResolvedScopeRow, ScopeV1Contract } from './contracts/scopeV1'
import { WORKFLOW_CROSSPLOT_NODE_TYPE } from './nodes/crossplot'
import { WORKFLOW_PICKETT_NODE_TYPE } from './nodes/pickett'
import type { Workflow, WorkflowEdge, WorkflowNode } from './types'

type CrossplotDocumentConfig = {
  charts: CrossplotConfig[]
  activeChartId: string
  selectionTool: 'pan'
  selectionColor: string
  selectionAction: 'add'
}
type Axis = { curveId: string; curveName: string; quantityType: string | null }
export type AxisPort = 'x' | 'y'
const PICKETT_AXIS_DEFAULTS = {
  xLog: true,
  yLog: true,
  xReversed: false,
  yReversed: false,
  xMin: 0.2,
  xMax: 2000,
  yMin: 0.01,
  yMax: 1,
}

export function getWorkflowCrossplotScope(workflow: Workflow | undefined, nodeId: string) {
  return workflow ? connectedScope(workflow, nodeId) : null
}

export function getWorkflowCrossplotRows(workflow: Workflow | undefined, nodeId: string) {
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  if (!workflow || !node || !isWorkflowCrossplotViewType(node.type)) return []
  const scope = connectedScope(workflow, node.id)
  const connectedAxes = connectedAxisRows(workflow, node.id)
  return candidateRowsForNode(scope, workflow, node, connectedAxes)
}

export function getWorkflowCrossplotAxisRows(workflow: Workflow | undefined, nodeId: string, port: AxisPort) {
  if (!workflow) return []
  return connectedRowsForPort(workflow, nodeId, port)
}

export function hasWorkflowCrossplotLaunchInputs(workflow: Workflow | undefined, nodeId: string) {
  if (!workflow) return false
  if (connectedScope(workflow, nodeId)) return true
  return Boolean(connectedAxis(workflow, nodeId, 'x', '') && connectedAxis(workflow, nodeId, 'y', ''))
}

export function launchWorkflowCrossplotNodes(workflowId: string, nodeId?: string) {
  const store = useWorkflowStore.getState()
  const workflow = store.getWorkflow(workflowId)
  if (!workflow) return []
  return workflow.nodes
    .filter((node) => isWorkflowCrossplotViewType(node.type))
    .filter((node) => !nodeId || node.id === nodeId || hasUpstream(workflow.edges, node.id, nodeId))
    .map((node) => launchWorkflowCrossplotNode(workflowId, node.id))
    .filter((id): id is string => Boolean(id))
}

export function launchWorkflowCrossplotNode(workflowId: string, nodeId: string) {
  const store = useWorkflowStore.getState()
  const workflow = store.getWorkflow(workflowId)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  if (!workflow || !node || !isWorkflowCrossplotViewType(node.type)) return null
  store.updateNodeStatus(workflowId, nodeId, 'running', null)
  const scope = connectedScope(workflow, node.id)
  const connectedAxes = connectedAxisRows(workflow, node.id)
  if (!scope && connectedAxes.length === 0) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Connect Crossplot to X/Y curve inputs or a scoped workflow node first.')
    return null
  }
  const rows = selectedRowsForNode(scope, workflow, node, connectedAxes)
  const datasets = datasetSelections(rows)
  if (datasets.length === 0) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'The connected inputs have no datasets to plot.')
    return null
  }
  const connectedX = connectedAxis(workflow, node.id, 'x', stringConfig(node, 'xAxisTerm'))
  const connectedY = connectedAxis(workflow, node.id, 'y', stringConfig(node, 'yAxisTerm'))
  if (node.type !== WORKFLOW_PICKETT_NODE_TYPE && ((connectedX && !connectedY) || (!connectedX && connectedY))) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Connect both X and Y curve inputs, or leave both axes to the scoped picker.')
    return null
  }
  const xAxis = connectedX ?? selectedAxis(rows, stringConfig(node, 'xAxisTerm'), null)
  const yAxis = connectedY ?? selectedAxis(rows, stringConfig(node, 'yAxisTerm'), xAxis)
  if (!xAxis || !yAxis) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Connect both X and Y curve inputs or choose both axes from scope.')
    return null
  }
  const colorAxis = selectedAxis(rows, stringConfig(node, 'colorAxisTerm'), null)
  const chart = {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart(chartName(node, xAxis, yAxis)),
    datasets,
    xCurve: xAxis ? { curveId: xAxis.curveId, curveName: xAxis.curveName } : null,
    yCurve: yAxis ? { curveId: yAxis.curveId, curveName: yAxis.curveName } : null,
    colorCurve: colorAxis ? { curveId: colorAxis.curveId, curveName: colorAxis.curveName } : null,
    showMineralLines: node.config.showMineralLines !== false,
  } satisfies CrossplotConfig
  if (xAxis) applyAxisDefaults(chart, 'x', xAxis.quantityType)
  if (yAxis) applyAxisDefaults(chart, 'y', yAxis.quantityType)
  applyAxisOverrides(chart, node, 'x')
  applyAxisOverrides(chart, node, 'y')
  applyPickettAxisDefaults(chart, node)
  applyColorOverrides(chart, node, colorAxis)
  applyPickettOverlay(chart, node)
  const documentId = upsertCrossplotDocument(previousDocumentId(node), chart.name, documentConfig(chart))
  store.applyNodeExecutionResult(workflowId, nodeId, { view: { documentId, chartId: chart.chartId, xCurve: chart.xCurve, yCurve: chart.yCurve } })
  return documentId
}

function connectedScope(workflow: Workflow, nodeId: string, visited = new Set<string>()): ScopeV1Contract | null {
  if (visited.has(nodeId)) return null
  visited.add(nodeId)
  const node = workflow.nodes.find((item) => item.id === nodeId)
  const ownScope = asScopeContract(node?.outputs.scope)
  if (ownScope && (!node || node.type !== 'scope' || sameScopeConfig(ownScope, node))) return ownScope
  const scopeEdge = workflow.edges.find((edge) => edge.targetNodeId === nodeId && edge.targetPortId === 'scope')
  if (scopeEdge) return connectedScope(workflow, scopeEdge.sourceNodeId, visited)
  for (const edge of workflow.edges.filter((item) => item.targetNodeId === nodeId)) {
    const scope = connectedScope(workflow, edge.sourceNodeId, visited)
    if (scope) return scope
  }
  return null
}

function selectedRowsForNode(scope: ScopeV1Contract | null, workflow: Workflow, node: WorkflowNode, axisRows: ResolvedScopeRow[]) {
  const rows = candidateRowsForNode(scope, workflow, node, axisRows)
  const selectedWellIds = stringArrayConfig(node.config.selectedWellIds, uniqueStrings(rows.map((row) => row.well_id)))
  const selectedDatasetIds = stringArrayConfig(node.config.selectedDatasetIds, uniqueStrings(rows.map((row) => row.dataset_id)))
  const selectedRows = rows.filter((row) => selectedWellIds.includes(row.well_id) && selectedDatasetIds.includes(row.dataset_id))
  const explicitDatasetFilter = isStringArray(node.config.selectedDatasetIds)
  const explicitWellFilter = isStringArray(node.config.selectedWellIds)
  const canUseConnectedAxes = (!explicitDatasetFilter || selectedDatasetIds.length > 0) && (!explicitWellFilter || selectedWellIds.length > 0)
  const selectedAxisRows = canUseConnectedAxes ? axisRows.filter((row) => selectedWellIds.includes(row.well_id)) : []
  return mergeRows([...selectedRows, ...selectedAxisRows])
}

function candidateRowsForNode(scope: ScopeV1Contract | null, workflow: Workflow, node: WorkflowNode, axisRows: ResolvedScopeRow[]) {
  const scopeRows = scope?.resolved.filter(isResolvedRow) ?? []
  return mergeRows([...scopeRows, ...projectRowsForScope([...scopeRows, ...axisRows]), ...connectedOutputRows(workflow, node.id), ...axisRows])
}

function projectRowsForScope(scopeRows: ResolvedScopeRow[]) {
  const wells = useProjectStore.getState().wells
  const scopedWellIds = new Set(scopeRows.map((row) => row.well_id).filter(Boolean))
  const scopedDatasetIds = new Set(scopeRows.map((row) => row.dataset_id).filter(Boolean))
  return wells
    .filter((well) => scopedWellIds.has(well.well_id))
    .flatMap((well) => well.datasets
      .filter((dataset) => scopedDatasetIds.has(dataset.id))
      .flatMap((dataset) => dataset.curves.map((curve) => projectRow(well, dataset, curve))))
}

function projectRow(well: Well, dataset: Dataset, curve: Curve): ResolvedScopeRow {
  return {
    well_id: well.well_id,
    well_name: well.well_name,
    dataset_id: dataset.id,
    dataset_name: dataset.name,
    dataset_type: dataset.dataset_type,
    curve_id: curve.curve_id,
    curve_name: curve.name,
    measurement: curve.measurement ?? undefined,
    standard_mnemonic: curve.standard_mnemonic ?? undefined,
    point_count: curve.point_count,
    depth_range_md: [0, 0],
    zones: [],
  }
}

function datasetSelections(rows: ResolvedScopeRow[]) {
  const selections: CrossplotDataset[] = []
  rows.forEach((row) => {
    const datasetId = stringValue(row.dataset_id)
    const selectionId = crossplotDatasetSelectionId({ wellId: row.well_id, datasetId })
    if (selections.some((item) => item.selectionId === selectionId)) return
    selections.push({
      selectionId,
      wellId: row.well_id,
      wellName: row.well_name || row.well_id,
      datasetId,
      datasetName: row.dataset_name || datasetId || 'All datasets',
      color: resolveCrossplotWellColor(selections, row.well_id),
      visible: true,
    })
  })
  return selections
}

function connectedOutputRows(workflow: Workflow, nodeId: string) {
  return workflow.edges
    .filter((edge) => edge.targetNodeId === nodeId && edge.targetPortId === 'scope')
    .flatMap((edge) => {
      const source = workflow.nodes.find((item) => item.id === edge.sourceNodeId)
      return source ? rowsFromOutput(source.outputs[edge.sourcePortId] ?? source.outputs.result) : []
    })
}

function connectedAxisRows(workflow: Workflow, nodeId: string) {
  return mergeRows(['x', 'y'].flatMap((port) => connectedRowsForPort(workflow, nodeId, port as AxisPort)))
}

function connectedAxis(workflow: Workflow, nodeId: string, port: AxisPort, term: string): Axis | null {
  const rows = connectedRowsForPort(workflow, nodeId, port)
  return selectedAxis(rows, term, null) ?? rows
    .map((row) => axisForRow(row, true))
    .find((axis): axis is Axis => Boolean(axis)) ?? null
}

function connectedRowsForPort(workflow: Workflow, nodeId: string, targetPortId: AxisPort) {
  return workflow.edges
    .filter((edge) => edge.targetNodeId === nodeId && edge.targetPortId === targetPortId)
    .flatMap((edge) => {
      const source = workflow.nodes.find((item) => item.id === edge.sourceNodeId)
      return source ? rowsFromOutput(source.outputs[edge.sourcePortId] ?? source.outputs.result) : []
    })
}

function selectedAxis(rows: ResolvedScopeRow[], term: string, exclude: Axis | null): Axis | null {
  const candidates = axisCandidates(rows)
  const normalizedTerm = normalize(term)
  if (normalizedTerm) {
    const explicit = rows.find((row) => [row.curve_name, row.measurement, row.standard_mnemonic, row.requirement?.value].map(normalize).includes(normalizedTerm))
    if (explicit) return axisForRow(explicit, true)
    const fuzzy = rows.find((row) => [row.curve_name, row.measurement, row.standard_mnemonic, row.requirement?.value].map(normalize).some((value) => value.includes(normalizedTerm)))
    return fuzzy ? axisForRow(fuzzy, true) : null
  }
  return candidates.find((candidate) => !exclude || candidate.axis.curveName !== exclude.curveName)?.axis ?? null
}

function axisCandidates(rows: ResolvedScopeRow[]) {
  const candidates: { axis: Axis; matches: string[] }[] = []
  const ordered = [...rows].sort((left, right) => (left.requirement_index ?? 999) - (right.requirement_index ?? 999))
  ordered.forEach((row) => {
    const axis = axisForRow(row, false)
    if (!axis || candidates.some((candidate) => candidate.axis.curveName === axis.curveName)) return
    candidates.push({
      axis,
      matches: [row.curve_name, row.measurement, row.standard_mnemonic, row.requirement?.value].map(normalize).filter(Boolean),
    })
  })
  return candidates
}

function axisForRow(row: ResolvedScopeRow, preferCurveName: boolean): Axis | null {
  const quantityType = row.measurement || row.requirement?.value || null
  const curveName = row.curve_name || (preferCurveName ? null : (row.standard_mnemonic || quantityType)) || row.curve_id
  return curveName ? { curveId: row.curve_id, curveName, quantityType } : null
}

function rowsFromOutput(value: unknown): ResolvedScopeRow[] {
  if (Array.isArray(value)) return value.flatMap(rowsFromOutput)
  if (!isRecord(value)) return []
  const scope = asScopeContract(value)
  if (scope) return scope.resolved.filter(isResolvedRow)
  const curveId = stringValue(value.curve_id)
  const wellId = stringValue(value.well_id)
  if (curveId && wellId) {
    const curveName = stringValue(value.curve_name) ?? curveId
    return [{
      well_id: wellId,
      well_name: stringValue(value.well_name) ?? wellId,
      dataset_id: stringValue(value.dataset_id) ?? '',
      dataset_name: stringValue(value.dataset_name) ?? 'Workflow output',
      curve_id: curveId,
      curve_name: curveName,
      measurement: stringValue(value.measurement) ?? undefined,
      point_count: 0,
      depth_range_md: [0, 0],
      zones: [],
    }]
  }
  if (Array.isArray(value.persisted_outputs)) return rowsFromOutput(value.persisted_outputs)
  if ('curve_out' in value) return rowsFromOutput(value.curve_out)
  if ('result' in value) return rowsFromOutput(value.result)
  return []
}

function mergeRows(rows: ResolvedScopeRow[]) {
  const byKey = new Map<string, ResolvedScopeRow>()
  rows.forEach((row) => {
    const key = `${row.well_id}:${row.dataset_id}:${row.curve_id}`
    if (!byKey.has(key)) byKey.set(key, row)
  })
  return [...byKey.values()]
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)))
}

function upsertCrossplotDocument(documentId: string | null, name: string, config: CrossplotDocumentConfig) {
  useAppStore.getState().setCurrentView('analysis')
  const plotInstances = usePlotInstanceStore.getState()
  const workspace = ensureWorkspace()
  if (documentId && workspace.updatePlotInWorkspace(documentId, { name, config })) {
    plotInstances.initInstance(documentId, 'crossplot', config)
    plotInstances.updateInstance(documentId, { chartId: config.activeChartId, activeChartTab: 0, config })
    syncCrossplotStore(config)
    fetchCrossplotData(config.activeChartId)
    return documentId
  }
  const nextDocumentId = workspace.openPlotInWorkspace('crossplot', { name, config })
  if (!nextDocumentId) {
    syncCrossplotStore(config)
    fetchCrossplotData(config.activeChartId)
    return config.activeChartId
  }
  plotInstances.initInstance(nextDocumentId, 'crossplot', config)
  plotInstances.updateInstance(nextDocumentId, { chartId: config.activeChartId, activeChartTab: 0, config })
  syncCrossplotStore(config)
  fetchCrossplotData(config.activeChartId)
  return nextDocumentId
}

function fetchCrossplotData(chartId: string) {
  const app = useAppStore.getState()
  const ready = app.backendPort ? Promise.resolve(app.backendPort) : app.refreshBackendPort()
  void ready
    .then((port) => {
      if (!useAppStore.getState().backendPort && port > 0) useAppStore.setState({ backendPort: port })
      return useCrossplotStore.getState().fetchData(chartId, { silent: true })
    })
    .catch(() => {
      useCrossplotStore.setState((state) => ({
        ...state,
        crossplotError: {
          ...state.crossplotError,
          [chartId]: 'Could not connect to the backend to load crossplot points.',
        },
      }))
    })
}

function ensureWorkspace() {
  const workspace = useWorkspaceStore.getState()
  if (workspace.activeWorkspaceId && workspace.workspaces.some((item) => item.id === workspace.activeWorkspaceId)) return workspace
  workspace.createWorkspace('Analysis')
  return useWorkspaceStore.getState()
}

function syncCrossplotStore(config: CrossplotDocumentConfig) {
  useCrossplotStore.setState((state) => ({
    ...state,
    charts: config.charts,
    activeChartId: config.activeChartId,
    selectionTool: config.selectionTool,
    selectionColor: config.selectionColor,
    selectionAction: config.selectionAction,
  }))
}

function documentConfig(chart: CrossplotConfig): CrossplotDocumentConfig {
  return {
    charts: [chart],
    activeChartId: chart.chartId,
    selectionTool: 'pan',
    selectionColor: 'var(--color-error)',
    selectionAction: 'add',
  }
}

function previousDocumentId(node: WorkflowNode) {
  return isRecord(node.outputs.view) ? stringValue(node.outputs.view.documentId) : null
}

function chartName(node: WorkflowNode, xAxis: Axis | null, yAxis: Axis | null) {
  const label = stringConfig(node, 'nodeLabel')
  if (label && !['Crossplot', 'Pickett Plot'].includes(label)) return label
  if (node.type === WORKFLOW_PICKETT_NODE_TYPE) {
    return xAxis && yAxis ? `Pickett Plot: ${xAxis.curveName} vs ${yAxis.curveName}` : 'Pickett Plot'
  }
  return xAxis && yAxis ? `${xAxis.curveName} vs ${yAxis.curveName}` : 'Crossplot'
}

function stringConfig(node: WorkflowNode, key: string) {
  return stringValue(node.config[key])?.trim() ?? ''
}

function applyAxisDefaults(chart: CrossplotConfig, axis: 'x' | 'y', quantityType: string | null) {
  const defaults = axisDefaults(axis, quantityType)
  if (axis === 'x') {
    chart.xLog = defaults.log
    chart.xMin = defaults.min
    chart.xMax = defaults.max
    chart.xReversed = defaults.reversed
    return
  }
  chart.yLog = defaults.log
  chart.yMin = defaults.min
  chart.yMax = defaults.max
  chart.yReversed = defaults.reversed
}

function applyAxisOverrides(chart: CrossplotConfig, node: WorkflowNode, axis: 'x' | 'y') {
  const log = booleanConfig(node, `${axis}Log`)
  const reversed = booleanConfig(node, `${axis}Reversed`)
  const min = optionalNumberConfig(node, `${axis}Min`)
  const max = optionalNumberConfig(node, `${axis}Max`)
  if (axis === 'x') {
    if (log !== null) chart.xLog = log
    if (reversed !== null) chart.xReversed = reversed
    if (min.present) chart.xMin = min.value
    if (max.present) chart.xMax = max.value
    return
  }
  if (log !== null) chart.yLog = log
  if (reversed !== null) chart.yReversed = reversed
  if (min.present) chart.yMin = min.value
  if (max.present) chart.yMax = max.value
}

function applyColorOverrides(chart: CrossplotConfig, node: WorkflowNode, colorAxis: Axis | null) {
  const colorBy = colorByConfig(node.config.colorBy)
  chart.colorBy = colorBy
  chart.colorCurve = colorBy === 'curve' && colorAxis ? { curveId: colorAxis.curveId, curveName: colorAxis.curveName } : null
  const colorMin = optionalNumberConfig(node, 'colorMin')
  const colorMax = optionalNumberConfig(node, 'colorMax')
  if (colorMin.present) chart.colorMin = colorMin.value
  if (colorMax.present) chart.colorMax = colorMax.value
}

function applyPickettOverlay(chart: CrossplotConfig, node: WorkflowNode) {
  if (node.type !== WORKFLOW_PICKETT_NODE_TYPE) return
  chart.pickettOverlay = pickettOverlayFromConfig(node.config)
}

function applyPickettAxisDefaults(chart: CrossplotConfig, node: WorkflowNode) {
  if (node.type !== WORKFLOW_PICKETT_NODE_TYPE) return
  Object.assign(chart, PICKETT_AXIS_DEFAULTS)
}

function booleanConfig(node: WorkflowNode, key: string) {
  return typeof node.config[key] === 'boolean' ? Boolean(node.config[key]) : null
}

function optionalNumberConfig(node: WorkflowNode, key: string): { present: boolean; value: number | null } {
  if (!Object.prototype.hasOwnProperty.call(node.config, key)) return { present: false, value: null }
  const value = node.config[key]
  return typeof value === 'number' || value === null ? { present: true, value } : { present: false, value: null }
}

function stringArrayConfig(value: unknown, fallback: string[]) {
  return isStringArray(value) ? value : fallback
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function colorByConfig(value: unknown): CrossplotConfig['colorBy'] {
  return value === 'depth' || value === 'curve' || value === 'quality' || value === 'well' ? value : 'well'
}

function hasUpstream(edges: WorkflowEdge[], nodeId: string, upstreamId: string | undefined, visited = new Set<string>()): boolean {
  if (!upstreamId || visited.has(nodeId)) return false
  visited.add(nodeId)
  return edges.some((edge) => edge.targetNodeId === nodeId && (edge.sourceNodeId === upstreamId || hasUpstream(edges, edge.sourceNodeId, upstreamId, visited)))
}

export function isWorkflowCrossplotViewType(type: string) {
  return type === WORKFLOW_CROSSPLOT_NODE_TYPE || type === WORKFLOW_PICKETT_NODE_TYPE
}

function sameScopeConfig(scope: ScopeV1Contract, node: WorkflowNode) {
  return JSON.stringify(scope.selection) === JSON.stringify(node.config.selection) &&
    JSON.stringify(scope.requirement) === JSON.stringify(node.config.requirement) &&
    JSON.stringify(scope.requirements ?? []) === JSON.stringify(node.config.requirements ?? [])
}

function asScopeContract(value: unknown): ScopeV1Contract | null {
  return isRecord(value) && Array.isArray(value.resolved) ? value as unknown as ScopeV1Contract : null
}

function isResolvedRow(value: unknown): value is ResolvedScopeRow {
  return isRecord(value) && Boolean(stringValue(value.well_id) && stringValue(value.curve_id))
}

function normalize(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function stringValue(value: unknown) {
  return typeof value === 'string' && value ? value : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

import { useAppStore } from '../../../shared/stores/appStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplot/crossplotStore.defaults'
import { axisDefaults } from '../../crossplot/components/panels/axisDefaults'
import { pickettOverlayFromConfig } from '../../crossplot/pickettLines'
import { colorByConfig } from './components/crossplotScopeHelpers'
import type { CrossplotConfig } from '../../crossplot/types'
import { useWorkflowStore } from '../store'
import { WORKFLOW_CROSSPLOT_NODE_TYPE } from './nodes/crossplot'
import { WORKFLOW_PICKETT_NODE_TYPE } from './nodes/pickett'
import type { Workflow, WorkflowEdge, WorkflowNode } from './types'
import {
  candidateRowsForNode,
  connectedAxis,
  connectedAxisRows,
  connectedScope,
  connectedRowsForPort,
  datasetSelections,
  selectedAxis,
  selectedRowsForNode,
  stringValue,
} from './workflowCrossplotScope'

type CrossplotDocumentConfig = {
  charts: CrossplotConfig[]
  activeChartId: string
  selectionTool: 'pan'
  selectionColor: string
  selectionAction: 'add'
}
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
  const axisRows = connectedAxisRows(workflow, node.id)
  return candidateRowsForNode(scope, workflow, node, axisRows)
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
  const axisRows = connectedAxisRows(workflow, node.id)
  if (!scope && axisRows.length === 0) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Connect Crossplot to X/Y curve inputs or a scoped workflow node first.')
    return null
  }
  const rows = selectedRowsForNode(scope, workflow, node, axisRows)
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
  applyAxisDefaults(chart, 'x', xAxis.quantityType)
  applyAxisDefaults(chart, 'y', yAxis.quantityType)
  applyAxisOverrides(chart, node, 'x')
  applyAxisOverrides(chart, node, 'y')
  applyPickettAxisDefaults(chart, node)
  applyColorOverrides(chart, node, colorAxis)
  applyPickettOverlay(chart, node)
  const documentId = upsertCrossplotDocument(previousDocumentId(node), chart.name, documentConfig(chart))
  store.applyNodeExecutionResult(workflowId, nodeId, { view: { documentId, chartId: chart.chartId, xCurve: chart.xCurve, yCurve: chart.yCurve } })
  return documentId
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
  const view = node.outputs.view
  if (typeof view !== 'object' || view === null || !('documentId' in view)) return null
  return stringValue(view.documentId)
}

function chartName(node: WorkflowNode, xAxis: { curveName: string } | null, yAxis: { curveName: string } | null) {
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

function applyColorOverrides(chart: CrossplotConfig, node: WorkflowNode, colorAxis: { curveId: string; curveName: string } | null) {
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

function hasUpstream(edges: WorkflowEdge[], nodeId: string, upstreamId: string | undefined, visited = new Set<string>()): boolean {
  if (!upstreamId || visited.has(nodeId)) return false
  visited.add(nodeId)
  return edges.some((edge) => edge.targetNodeId === nodeId && (edge.sourceNodeId === upstreamId || hasUpstream(edges, edge.sourceNodeId, upstreamId, visited)))
}

export function isWorkflowCrossplotViewType(type: string) {
  return type === WORKFLOW_CROSSPLOT_NODE_TYPE || type === WORKFLOW_PICKETT_NODE_TYPE
}

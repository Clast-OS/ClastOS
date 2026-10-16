/**
 * Depth Alignment view-node launcher.
 *
 * The Depth Alignment workflow node is a view node: it never runs on the
 * backend. Launching it resolves the reference/target curves from connected
 * curve inputs or from the node's scope-style pickers (wells → datasets →
 * curves), then opens (or updates) a `depth_align` plot document in the
 * workspace. Anchors are user work: relaunching the same curve pair keeps
 * them, switching curves starts a fresh alignment.
 */
import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { useWorkflowStore } from '../store'
import type { Well } from '../../project-browser/types'
import type { DepthAlignConfig, DepthAlignCurveRef } from '../../depth-align/types'
import { matchesCurveFilters } from './components/scopeOptionMatchers'
import { WORKFLOW_DEPTH_ALIGN_NODE_TYPE } from './nodes/depthAlign'
import { bestCurveMatch, curvePanelRows, uniqueStrings } from './components/crossplotScopeHelpers'
import { candidateRowsForNode, connectedRowsForPort, connectedScope, isResolvedRow, stringArrayConfig, stringValue } from './workflowCrossplotScope'
import type { ResolvedScopeRow } from './contracts/scopeV1'
import type { Workflow, WorkflowEdge, WorkflowNode } from './types'

export interface CurveBinding {
  curveId: string
  curveName: string
  wellId: string
  wellName: string
}

export interface DepthAlignPanelRows {
  datasetRows: Array<{ id: string; name: string; satisfies: boolean; meta?: string; datasetIds: string[] }>
  matchingDatasetIds: string[]
  matchingWellIds: string[]
  wellRows: Array<{ id: string; name: string; satisfies: boolean; meta?: string }>
}

export function isWorkflowDepthAlignViewType(type: string) {
  return type === WORKFLOW_DEPTH_ALIGN_NODE_TYPE
}

export function launchWorkflowDepthAlignNodes(workflowId: string, nodeId?: string) {
  const store = useWorkflowStore.getState()
  const workflow = store.getWorkflow(workflowId)
  if (!workflow) return []
  return workflow.nodes
    .filter((node) => isWorkflowDepthAlignViewType(node.type))
    .filter((node) => !nodeId || node.id === nodeId || hasUpstream(workflow.edges, node.id, nodeId))
    .map((node) => launchWorkflowDepthAlignNode(workflowId, node.id))
    .filter((id): id is string => Boolean(id))
}

export function launchWorkflowDepthAlignNode(workflowId: string, nodeId: string): string | null {
  const store = useWorkflowStore.getState()
  const workflow = store.getWorkflow(workflowId)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  if (!workflow || !node || !isWorkflowDepthAlignViewType(node.type)) return null
  store.updateNodeStatus(workflowId, nodeId, 'running', null)
  const scope = connectedScope(workflow, node.id)
  const rows = candidateRowsForNode(scope, workflow, node, []).filter(isResolvedRow)
  const reference = resolveCurveBinding(node, workflow, rows, 'reference')
  if (!reference) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Pick a reference curve in the node properties first.')
    return null
  }
  const target = resolveCurveBinding(node, workflow, rows, 'target')
  if (!target) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Pick a target curve in the node properties first.')
    return null
  }
  if (reference.curveId === target.curveId) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Pick two different curves to align.')
    return null
  }
  if (reference.wellId !== target.wellId) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'The reference and target curves must belong to the same well.')
    return null
  }
  const config: DepthAlignConfig = {
    wellId: reference.wellId,
    wellName: reference.wellName,
    reference: toCurveRef(reference),
    target: toCurveRef(target),
  }
  const documentId = upsertDepthAlignDocument(previousDocumentId(node), viewName(node, reference, target), config)
  if (!documentId) {
    store.updateNodeStatus(workflowId, nodeId, 'error', 'Could not open the Depth Alignment view.')
    return null
  }
  store.applyNodeExecutionResult(workflowId, nodeId, { view: { documentId } })
  return documentId
}

/**
 * Keep the user's anchors when relaunching the same curve pair; a new pair is
 * a new alignment session (fresh anchors, default output name) but keeps the
 * dataset/conflict preferences.
 */
export function mergeDepthAlignConfig(existing: DepthAlignConfig | undefined, next: DepthAlignConfig): DepthAlignConfig {
  if (!existing) return { ...next, anchors: next.anchors ?? [] }
  const samePair =
    existing.reference?.curveId === next.reference?.curveId &&
    existing.target?.curveId === next.target?.curveId
  if (samePair) return { ...existing, ...next }
  return {
    ...next,
    anchors: [],
    outputCurveName: null,
    outputDatasetName: existing.outputDatasetName ?? null,
    onConflict: existing.onConflict ?? 'overwrite',
  }
}

/**
 * Wells/datasets panel rows for the node properties. Mirrors the crossplot
 * dataset panel, but an unpicked curve list shows every dataset (satisfies
 * true) so wells and datasets are selectable before the curves are picked.
 */
export function buildDepthAlignPanelRows(
  wells: Well[],
  curveNames: string[],
  selectedWellIds: Set<string>,
  selectedDatasetIds: Set<string>,
): DepthAlignPanelRows {
  const mnemonics = new Set(curveNames.map((value) => value.trim().toLowerCase()).filter(Boolean))
  const allEntries = wells.flatMap((well) => well.datasets.map((dataset) => ({
    dataset,
    well,
    satisfiesRequirement: mnemonics.size === 0 || matchesCurveFilters(dataset, mnemonics, new Set(), true),
  })))
  const visible = (skip: 'dataset' | 'well') => allEntries.filter((entry) => {
    if (!entry.satisfiesRequirement) return false
    if (skip !== 'well' && selectedWellIds.size > 0 && !selectedWellIds.has(entry.well.well_id)) return false
    if (skip !== 'dataset' && selectedDatasetIds.size > 0 && !selectedDatasetIds.has(entry.dataset.id)) return false
    return true
  })
  const matchingDatasetEntryIds = new Set(visible('dataset').map((entry) => entry.dataset.id))
  const matchingWellIds = uniqueStrings(visible('well').map((entry) => entry.well.well_id))
  const datasetRows = [...allEntries.reduce((map, entry) => {
    const row = map.get(entry.dataset.name) ?? { datasetIds: [] as string[], id: entry.dataset.name, name: entry.dataset.name, wellNames: [] as string[] }
    row.datasetIds.push(entry.dataset.id)
    if (!row.wellNames.includes(entry.well.well_name)) row.wellNames.push(entry.well.well_name)
    map.set(entry.dataset.name, row)
    return map
  }, new Map<string, { datasetIds: string[]; id: string; name: string; wellNames: string[] }>()).values()].map((row) => ({
    datasetIds: row.datasetIds,
    id: row.id,
    meta: row.wellNames.length === 1 ? row.wellNames[0] : `${row.wellNames.length} wells`,
    name: row.name,
    satisfies: row.datasetIds.some((datasetId) => matchingDatasetEntryIds.has(datasetId)),
  }))
  const wellRows = wells.map((well) => ({
    id: well.well_id,
    meta: `${well.datasets.length} dataset${well.datasets.length === 1 ? '' : 's'}`,
    name: well.well_name,
    satisfies: matchingWellIds.includes(well.well_id),
  }))
  return {
    datasetRows,
    matchingDatasetIds: datasetRows.filter((row) => row.satisfies).map((row) => row.id),
    matchingWellIds,
    wellRows,
  }
}

function resolveCurveBinding(
  node: WorkflowNode,
  workflow: Workflow,
  rows: ResolvedScopeRow[],
  side: 'reference' | 'target',
): CurveBinding | null {
  const name = stringConfig(node, side === 'reference' ? 'referenceCurveName' : 'targetCurveName')
  const connected = connectedRowsForPort(workflow, node.id, side).filter(isResolvedRow)
  if (connected.length > 0) {
    const row = pickRow(connected, name)
    return row ? rowBinding(row) : null
  }
  const wells = useProjectStore.getState().wells
  const curveId = stringConfig(node, side === 'reference' ? 'referenceCurveId' : 'targetCurveId')
  const byId = curveId ? findCurveBinding(curveId, wells, rows) : null
  if (byId) return byId
  if (!name) return null
  const scopedWellIds = new Set(rows.map((row) => row.well_id))
  const panelWells = scopedWellIds.size > 0 ? wells.filter((well) => scopedWellIds.has(well.well_id)) : wells
  const selectedWellIds = stringArrayConfig(node.config.selectedWellIds, panelWells.map((well) => well.well_id))
  const selectedDatasetIds = stringArrayConfig(node.config.selectedDatasetIds, uniqueStrings(panelWells.flatMap((well) => well.datasets.map((dataset) => dataset.id))))
  const match = bestCurveMatch(curvePanelRows(rows, panelWells, selectedWellIds, selectedDatasetIds), name)
  return match ? findCurveBinding(match.id, wells, rows) : null
}

function findCurveBinding(curveId: string, wells: Well[], rows: ResolvedScopeRow[]): CurveBinding | null {
  for (const well of wells) {
    for (const dataset of well.datasets) {
      const curve = dataset.curves.find((item) => item.curve_id === curveId)
      if (curve) return { curveId: curve.curve_id, curveName: curve.name, wellId: well.well_id, wellName: well.well_name }
    }
  }
  const row = rows.find((item) => item.curve_id === curveId)
  return row ? rowBinding(row) : null
}

function rowBinding(row: ResolvedScopeRow): CurveBinding {
  return {
    curveId: row.curve_id,
    curveName: row.curve_name || row.curve_id,
    wellId: row.well_id,
    wellName: row.well_name || row.well_id,
  }
}

function pickRow(rows: ResolvedScopeRow[], term: string): ResolvedScopeRow | null {
  const normalized = term.trim().toLowerCase()
  if (!normalized) return rows[0] ?? null
  const haystack = (row: ResolvedScopeRow) => [row.curve_name, row.measurement, row.standard_mnemonic].map((value) => (value ?? '').trim().toLowerCase())
  return rows.find((row) => haystack(row).includes(normalized))
    ?? rows.find((row) => haystack(row).some((value) => value.includes(normalized)))
    ?? null
}

function toCurveRef(binding: CurveBinding): DepthAlignCurveRef {
  return {
    curveId: binding.curveId,
    curveName: binding.curveName,
    unit: '',
    wellId: binding.wellId,
    wellName: binding.wellName,
  }
}

function upsertDepthAlignDocument(documentId: string | null, name: string, config: DepthAlignConfig): string | null {
  useAppStore.getState().setCurrentView('analysis')
  const plotInstances = usePlotInstanceStore.getState()
  const workspace = ensureWorkspace()
  const existing = documentId ? (plotInstances.instances[documentId]?.config as DepthAlignConfig | undefined) : undefined
  const nextConfig = mergeDepthAlignConfig(existing, config)
  if (documentId && workspace.updatePlotInWorkspace(documentId, { name, config: nextConfig })) {
    plotInstances.initInstance(documentId, 'depth_align', nextConfig)
    plotInstances.updateInstance(documentId, { config: nextConfig })
    return documentId
  }
  const nextDocumentId = workspace.openPlotInWorkspace('depth_align', { name, config: nextConfig })
  if (!nextDocumentId) return null
  plotInstances.initInstance(nextDocumentId, 'depth_align', nextConfig)
  plotInstances.updateInstance(nextDocumentId, { config: nextConfig })
  return nextDocumentId
}

function ensureWorkspace() {
  const workspace = useWorkspaceStore.getState()
  if (workspace.activeWorkspaceId && workspace.workspaces.some((item) => item.id === workspace.activeWorkspaceId)) return workspace
  workspace.createWorkspace('Analysis')
  return useWorkspaceStore.getState()
}

function previousDocumentId(node: WorkflowNode) {
  const view = node.outputs.view
  if (typeof view !== 'object' || view === null || !('documentId' in view)) return null
  return stringValue(view.documentId)
}

function viewName(node: WorkflowNode, reference: CurveBinding, target: CurveBinding) {
  const label = stringConfig(node, 'nodeLabel')
  if (label && label !== 'Depth Alignment') return label
  return `Depth Alignment: ${reference.curveName} → ${target.curveName}`
}

function stringConfig(node: WorkflowNode, key: string) {
  return stringValue(node.config[key])?.trim() ?? ''
}

function hasUpstream(edges: WorkflowEdge[], nodeId: string, upstreamId: string | undefined, visited = new Set<string>()): boolean {
  if (!upstreamId || visited.has(nodeId)) return false
  visited.add(nodeId)
  return edges.some((edge) => edge.targetNodeId === nodeId && (edge.sourceNodeId === upstreamId || hasUpstream(edges, edge.sourceNodeId, upstreamId, visited)))
}

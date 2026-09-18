import { useProjectStore } from '../../../shared/stores/projectStore'
import type { Curve, Dataset, Well } from '../../project-browser/types'
import { crossplotDatasetSelectionId } from '../../crossplot/crossplotDatasetSelectionId'
import { resolveCrossplotWellColor } from '../../crossplot/resolveCrossplotWellColor'
import type { CrossplotDataset } from '../../crossplot/types'
import type { ResolvedScopeRow, ScopeV1Contract } from './contracts/scopeV1'
import type { Workflow, WorkflowNode } from './types'

export type Axis = { curveId: string; curveName: string; quantityType: string | null }
export type AxisPort = 'x' | 'y'

export function connectedScope(workflow: Workflow, nodeId: string, visited = new Set<string>()): ScopeV1Contract | null {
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

export function selectedRowsForNode(scope: ScopeV1Contract | null, workflow: Workflow, node: WorkflowNode, axisRows: ResolvedScopeRow[]) {
  const rows = candidateRowsForNode(scope, workflow, node, axisRows)
  const selectedWellIds = stringArrayConfig(node.config.selectedWellIds, uniqueStrings(rows.map((row) => row.well_id)))
  const selectedDatasetIds = stringArrayConfig(node.config.selectedDatasetIds, uniqueStrings(rows.map((row) => row.dataset_id)))
  const selectedRows = rows.filter((row) => selectedWellIds.includes(row.well_id) && selectedDatasetIds.includes(row.dataset_id))
  const explicitDatasetFilter = isStringArray(node.config.selectedDatasetIds)
  const explicitWellFilter = isStringArray(node.config.selectedWellIds)
  const canUseConnectedAxes = (!explicitDatasetFilter || selectedDatasetIds.length > 0) && (!explicitWellFilter || selectedWellIds.length > 0)
  const filteredAxisRows = canUseConnectedAxes ? axisRows.filter((row) => selectedWellIds.includes(row.well_id)) : []
  return mergeRows([...selectedRows, ...filteredAxisRows])
}

export function candidateRowsForNode(scope: ScopeV1Contract | null, workflow: Workflow, node: WorkflowNode, axisRows: ResolvedScopeRow[]) {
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

export function datasetSelections(rows: ResolvedScopeRow[]) {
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

export function connectedAxisRows(workflow: Workflow, nodeId: string) {
  return mergeRows(['x', 'y'].flatMap((port) => connectedRowsForPort(workflow, nodeId, port as AxisPort)))
}

export function connectedAxis(workflow: Workflow, nodeId: string, port: AxisPort, term: string): Axis | null {
  const rows = connectedRowsForPort(workflow, nodeId, port)
  return selectedAxis(rows, term, null) ?? rows
    .map((row) => axisForRow(row, true))
    .find((axis): axis is Axis => Boolean(axis)) ?? null
}

export function connectedRowsForPort(workflow: Workflow, nodeId: string, targetPortId: AxisPort) {
  return workflow.edges
    .filter((edge) => edge.targetNodeId === nodeId && edge.targetPortId === targetPortId)
    .flatMap((edge) => {
      const source = workflow.nodes.find((item) => item.id === edge.sourceNodeId)
      return source ? rowsFromOutput(source.outputs[edge.sourcePortId] ?? source.outputs.result) : []
    })
}

export function selectedAxis(rows: ResolvedScopeRow[], term: string, exclude: Axis | null): Axis | null {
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

export function stringArrayConfig(value: unknown, fallback: string[]) {
  return isStringArray(value) ? value : fallback
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

export function normalize(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function stringValue(value: unknown) {
  return typeof value === 'string' && value ? value : null
}

function sameScopeConfig(scope: ScopeV1Contract, node: WorkflowNode) {
  return JSON.stringify(scope.selection) === JSON.stringify(node.config.selection) &&
    JSON.stringify(scope.requirement) === JSON.stringify(node.config.requirement) &&
    JSON.stringify(scope.requirements ?? []) === JSON.stringify(node.config.requirements ?? [])
}

function asScopeContract(value: unknown): ScopeV1Contract | null {
  return isRecord(value) && Array.isArray(value.resolved) ? value as unknown as ScopeV1Contract : null
}

export function isResolvedRow(value: unknown): value is ResolvedScopeRow {
  return isRecord(value) && Boolean(stringValue(value.well_id) && stringValue(value.curve_id))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

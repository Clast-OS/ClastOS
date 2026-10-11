import type { Well } from '../../../project-browser/types'
import type { ScopeV1Contract } from '../contracts/scopeV1'
import type { Workflow } from '../types'

export interface TrainScopeWell { wellId: string; wellName: string }
export interface TrainScopeMeasurement { axis: 'measurement' | 'mnemonic'; value: string }

export interface TrainScopeCurve { name: string; measurement: string | null }
export interface TrainScopeDataset { datasetId: string; datasetName: string }
export interface TrainScopeWellCurves {
  wellId: string
  wellName: string
  curves: string[]
  /** Datasets the well contributes to the scope (from the Scope selection). */
  datasets: TrainScopeDataset[]
}

export interface TrainScope {
  connected: boolean
  fromRun: boolean
  wells: TrainScopeWell[]
  measurements: TrainScopeMeasurement[]
  /** Curves picked in the Scope node, with measurements when known. */
  curves: TrainScopeCurve[]
  /** Resolved curves per well from the last Scope run. Empty before the first run. */
  wellCurves: TrainScopeWellCurves[]
}

const getScopeNode = (workflow: Workflow | undefined, nodeId: string) => {
  if (!workflow) return undefined
  // Walk upstream to the Scope node — the model edge (Train → Predict) may be
  // the first edge targeting the node, so port-aware matching is required.
  const queue = [nodeId]
  const seen = new Set<string>()
  while (queue.length > 0) {
    const current = queue.shift() as string
    if (seen.has(current)) continue
    seen.add(current)
    for (const edge of workflow.edges) {
      if (edge.targetNodeId !== current) continue
      if (edge.sourcePortId === 'scope' && edge.targetPortId === 'scope') {
        const candidate = workflow.nodes.find((node) => node.id === edge.sourceNodeId)
        if (candidate?.type === 'scope') return candidate
      }
      queue.push(edge.sourceNodeId)
    }
  }
  return undefined
}

const sameSelection = (contract: ScopeV1Contract, scopeNode: NonNullable<ReturnType<typeof getScopeNode>>) =>
  JSON.stringify(contract.selection ?? null) === JSON.stringify((scopeNode.config.selection ?? null)) &&
  JSON.stringify(contract.requirements ?? []) === JSON.stringify((scopeNode.config.requirements ?? []))

const pushUniqueWell = (wells: TrainScopeWell[], wellId: string, wellName: string) => {
  if (wellId && !wells.some((item) => item.wellId === wellId)) wells.push({ wellId, wellName: wellName || wellId })
}

const pushUniqueDataset = (datasets: TrainScopeDataset[], datasetId: string, datasetName: string) => {
  const name = (datasetName || datasetId).trim()
  if (!name || datasets.some((item) => item.datasetName.toLowerCase() === name.toLowerCase())) return
  datasets.push({ datasetId, datasetName: name })
}

/** Datasets a scoped well contributes: the Scope dataset filter resolved
 *  against the project inventory (empty filter = all of the well's datasets,
 *  matching the backend, which applies no dataset filter then). */
const datasetsForWell = (well: Well | undefined, datasetFilter: string[]): TrainScopeDataset[] => {
  const datasets: TrainScopeDataset[] = []
  if (well) {
    for (const dataset of well.datasets) {
      if (datasetFilter.length === 0 || datasetFilter.some((name) => name.toLowerCase() === dataset.name.toLowerCase())) {
        pushUniqueDataset(datasets, dataset.id, dataset.name)
      }
    }
    return datasets
  }
  for (const raw of datasetFilter) pushUniqueDataset(datasets, '', String(raw))
  return datasets
}
const pushUniqueMeasurement = (items: TrainScopeMeasurement[], axis: 'measurement' | 'mnemonic', value: string) => {
  const trimmed = value.trim()
  if (!trimmed || items.some((item) => item.axis === axis && item.value.toLowerCase() === trimmed.toLowerCase())) return
  items.push({ axis, value: trimmed })
}

const requirementAxis = (value: unknown): 'measurement' | 'mnemonic' =>
  typeof value === 'string' && !value.includes(':') && !value.includes('_') ? 'mnemonic' : 'measurement'

export function resolveTrainScope(
  workflow: Workflow | undefined,
  nodeId: string,
  projectWells: Well[],
): TrainScope {
  const scopeNode = getScopeNode(workflow, nodeId)
  if (!scopeNode) {
    return { connected: false, fromRun: false, wells: [], measurements: [], curves: [], wellCurves: [] }
  }
  const selection = (scopeNode.config.selection ?? {}) as { well_ids?: string[]; dataset_name_filter?: string[]; curve_name_filter?: string[] }
  const datasetFilter = (selection.dataset_name_filter ?? []).map((name) => String(name))
  const configuredCurves: TrainScopeCurve[] = []
  for (const raw of selection.curve_name_filter ?? []) {
    const name = String(raw).trim()
    if (name && !configuredCurves.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
      configuredCurves.push({ name, measurement: null })
    }
  }

  // Post-run path: live contract from the connected Scope node.
  const contract = scopeNode.outputs?.scope as ScopeV1Contract | undefined
  if (contract?.resolved?.length && sameSelection(contract, scopeNode)) {
    const wells: TrainScopeWell[] = []
    const measurements: TrainScopeMeasurement[] = []
    const curves: TrainScopeCurve[] = []
    const byWell = new Map<string, TrainScopeWellCurves>()
    for (const row of contract.resolved) {
      pushUniqueWell(wells, row.well_id, row.well_name)
      if (row.requirement?.value) pushUniqueMeasurement(measurements, row.requirement.axis, row.requirement.value)
      if (row.measurement) pushUniqueMeasurement(measurements, 'measurement', String(row.measurement))
      if (row.curve_name) {
        pushUniqueMeasurement(measurements, 'mnemonic', String(row.curve_name))
        const name = String(row.curve_name)
        const measurement = row.measurement ? String(row.measurement) : null
        const existing = curves.find((item) => item.name.toLowerCase() === name.toLowerCase())
        if (!existing) curves.push({ name, measurement })
        else if (!existing.measurement && measurement) existing.measurement = measurement
        let well = byWell.get(row.well_id)
        if (!well) {
          well = { wellId: row.well_id, wellName: row.well_name || row.well_id, curves: [], datasets: [] }
          byWell.set(row.well_id, well)
        }
        if (!well.curves.some((item) => item.toLowerCase() === name.toLowerCase())) well.curves.push(name)
        pushUniqueDataset(well.datasets, String(row.dataset_id ?? ''), String(row.dataset_name ?? ''))
      }
    }
    // Resolved rows already honor the scope curve filter; fall back to the
    // configured picks when the contract predates them.
    return {
      connected: true,
      fromRun: true,
      wells,
      measurements,
      curves: curves.length > 0 ? curves : configuredCurves,
      wellCurves: Array.from(byWell.values()),
    }
  }

  // Pre-run path: scope config selection + requirements (no run yet).
  const requirements = (scopeNode.config.requirements ?? []) as Array<{ axis?: string; value?: string }>
  const requirement = scopeNode.config.requirement as { axis?: string; value?: string } | undefined
  const wells: TrainScopeWell[] = []
  const wellCurves: TrainScopeWellCurves[] = []
  for (const wellId of selection.well_ids ?? []) {
    const well = projectWells.find((item) => item.well_id === wellId)
    pushUniqueWell(wells, wellId, well?.well_name ?? wellId)
    wellCurves.push({
      wellId,
      wellName: well?.well_name ?? wellId,
      curves: configuredCurves.map((curve) => curve.name),
      datasets: datasetsForWell(well, datasetFilter),
    })
  }
  const measurements: TrainScopeMeasurement[] = []
  for (const item of [...requirements, ...(requirement?.value ? [requirement] : [])]) {
    if (!item?.value) continue
    pushUniqueMeasurement(measurements, item.axis === 'mnemonic' ? 'mnemonic' : requirementAxis(item.value), item.value)
  }
  return { connected: true, fromRun: false, wells, measurements, curves: configuredCurves, wellCurves }
}

/**
 * Measurements adopted from scope picks, excluding the target and its own
 * measurement (a target is never its own feature). Pure.
 */
export function syncFeaturesFromScope(curves: TrainScopeCurve[], exclude: string[]): string[] {
  const banned = new Set(exclude.map((item) => item.trim().toLowerCase()).filter(Boolean))
  const seen = new Set<string>()
  const output: string[] = []
  for (const curve of curves) {
    const item = (curve.measurement ?? curve.name).trim()
    const lower = item.toLowerCase()
    if (!item || banned.has(lower) || seen.has(lower)) continue
    seen.add(lower)
    output.push(item)
  }
  return output
}

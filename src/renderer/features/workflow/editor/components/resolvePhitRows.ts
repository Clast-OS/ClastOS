import type { Well, Dataset, Curve } from '../../../project-browser/types'
import type { Workflow } from '../types'
import type { ScopeQuery } from './scopeQueryTypes'
import { hasPick, hasText, matchesCurveFilters } from './scopeOptionMatchers'
import type { PhitPreviewRow } from './phitConfig'
import type { ResolvedScopeRow, ScopeV1Contract } from '../contracts/scopeV1'
import { filterScopeContract } from './targetScopeContract'

const DENSITY_NAMES = ['bulk_density', 'bulk density', 'rhob', 'den', 'density']
const NEUTRON_NAMES = ['neutron_porosity', 'neutron porosity', 'nphi', 'neu', 'tnph', 'phin', 'neutron']
const curveName = (curve: Curve) => (curve.measurement ?? curve.standard_mnemonic ?? curve.name).toLowerCase()
const isDensity = (curve: Curve) => DENSITY_NAMES.includes(curveName(curve))
const isNeutron = (curve: Curve) => NEUTRON_NAMES.includes(curveName(curve))
const pickPair = (datasets: Dataset[]) => {
  const curves = datasets.filter((d) => d.source !== 'zone').flatMap((d) => d.curves.map((curve) => ({ dataset: d, curve })))
  const density = curves.find(({ curve }) => isDensity(curve))
  const neutron = curves.find(({ curve }) => isNeutron(curve))
  return density && neutron ? { density, neutron } : null
}
const getScopeNode = (workflow: Workflow | undefined, nodeId: string) =>
  workflow?.nodes.find((node) =>
    node.id === workflow.edges.find((edge) => edge.targetNodeId === nodeId)?.sourceNodeId &&
    node.type === 'scope'
  )
const getPhitNode = (workflow: Workflow | undefined, nodeId: string) =>
  workflow?.nodes.find((node) => node.id === nodeId && node.type === 'phit')
const contractMatchesScopeConfig = (contract: ScopeV1Contract, scopeNode: NonNullable<ReturnType<typeof getScopeNode>>) =>
  JSON.stringify(contract.selection) === JSON.stringify(scopeNode.config.selection) &&
  JSON.stringify(contract.requirements ?? contract.requirement) === JSON.stringify(scopeNode.config.requirements ?? scopeNode.config.requirement)

const rowMatches = (row: ResolvedScopeRow, feature: string) => {
  const wanted = feature.toLowerCase()
  if ((row.requirement?.value ?? '').toLowerCase() === wanted) return true
  return (row.measurement ?? '').toLowerCase() === wanted || row.curve_name.toLowerCase() === wanted
}

function rowsFromOracle(contract: ScopeV1Contract, densityFeature: string, neutronFeature: string): PhitPreviewRow[] {
  // One row per well (full interval) or per well × zone. When a well has
  // several density/neutron rows, prefer the same dataset, else first match.
  const byWell = new Map<string, ResolvedScopeRow[]>()
  for (const row of contract.resolved) {
    const list = byWell.get(row.well_id) ?? []
    list.push(row)
    byWell.set(row.well_id, list)
  }
  const rows: PhitPreviewRow[] = []
  for (const wellRows of byWell.values()) {
    const densityRows = wellRows.filter((row) => rowMatches(row, densityFeature))
    const neutronRows = wellRows.filter((row) => rowMatches(row, neutronFeature))
    if (!densityRows.length || !neutronRows.length) continue
    const density = densityRows[0]
    const neutronByDataset = new Map(neutronRows.map((row) => [row.dataset_id, row]))
    const neutron = neutronByDataset.get(density.dataset_id) ?? neutronRows[0]
    const zones = density.zones ?? []
    const push = (key: string, zoneName: string, topMd: number | null, baseMd: number | null) => rows.push({
      key, wellId: density.well_id, wellName: density.well_name, zoneName, topMd, baseMd,
      densityCurveId: density.curve_id, densityCurveName: density.curve_name,
      neutronCurveId: neutron.curve_id, neutronCurveName: neutron.curve_name,
    })
    if (zones.length > 0) {
      for (const zone of zones) push(`${density.well_id}:${zone.zone_id}`, zone.zone_name, zone.top_md, zone.base_md)
    } else {
      push(`${density.well_id}:full`, 'Full interval', null, null)
    }
  }
  return rows
}

const validDatasets = (well: Well, query: ScopeQuery) => {
  const mnemonics = new Set((query.curves?.mnemonics ?? []).map((item) => item.toLowerCase()))
  const measures = new Set((query.curves?.measurement_in?.length ? query.curves.measurement_in : ['bulk_density', 'neutron_porosity']).map((item) => item.toLowerCase()))
  return well.datasets.filter((dataset) =>
    dataset.source !== 'zone' &&
    (!(query.datasets?.name_in?.length) || query.datasets.name_in.includes(dataset.name)) &&
    hasText(dataset.name, query.datasets?.name_like) &&
    (!(query.datasets?.type_in?.length) || query.datasets.type_in.includes(dataset.dataset_type)) &&
    matchesCurveFilters(dataset, mnemonics, measures, Boolean(query.curves?.require_all)),
  )
}

export function resolvePhitRows(workflow: Workflow | undefined, nodeId: string, wells: Well[]): PhitPreviewRow[] {
  const scopeNode = getScopeNode(workflow, nodeId)
  if (!scopeNode) return []
  const phitNode = getPhitNode(workflow, nodeId)
  const densityFeature = typeof phitNode?.config.densityFeature === 'string' && phitNode.config.densityFeature.trim() ? phitNode.config.densityFeature : 'bulk_density'
  const neutronFeature = typeof phitNode?.config.neutronFeature === 'string' && phitNode.config.neutronFeature.trim() ? phitNode.config.neutronFeature : 'neutron_porosity'

  // Oracle contract path: scope node has emitted a ScopeV1Contract
  const oracleContract = scopeNode.outputs?.scope as ScopeV1Contract | undefined
  if (oracleContract?.resolved?.length && contractMatchesScopeConfig(oracleContract, scopeNode)) {
    const scoped = filterScopeContract(oracleContract, 'phit', scopeNode.config)
    return scoped?.resolved?.length ? rowsFromOracle(scoped, densityFeature, neutronFeature) : []
  }

  // Legacy path: old query-based scope config
  const query = scopeNode.config.query as ScopeQuery | undefined
  if (!query) return []
  const matched = wells.filter((well) =>
    (!query.wells?.ids?.length || query.wells.ids.includes(well.well_id)) &&
    (!query?.wells?.name_in?.length || query.wells.name_in.includes(well.well_name)) &&
    hasPick(query?.wells?.field_in, well.field) && hasPick(query?.wells?.operator_in, well.operator) &&
    hasPick(query?.wells?.basin_in, well.basin) && hasText(well.well_name, query?.wells?.name_like))
  return matched.flatMap<PhitPreviewRow>((well) => {
    const pair = pickPair(validDatasets(well, query))
    if (!pair) return []
    const base = {
      wellId: well.well_id, wellName: well.well_name,
      densityCurveId: pair.density.curve.curve_id, densityCurveName: pair.density.curve.name,
      neutronCurveId: pair.neutron.curve.curve_id, neutronCurveName: pair.neutron.curve.name,
    }
    if (query?.zone_mode !== 'zones') return [{ ...base, key: `${well.well_id}:full`, zoneName: 'Full interval', topMd: null, baseMd: null }]
    const zoneDataset = well.datasets.find((dataset) => (dataset.zones?.length ?? 0) > 0 && (!query.zone_dataset_name || dataset.name === query.zone_dataset_name))
    const zoneNames = query.zone_names ?? query.zones?.names
    const zones = zoneDataset?.zones?.filter((zone) => !zoneNames?.length || zoneNames.includes(zone.name)) ?? []
    return zones.map((zone) => ({ ...base, key: `${well.well_id}:${zone.id}`, zoneName: zone.name, topMd: zone.top_md, baseMd: zone.base_md }))
  })
}

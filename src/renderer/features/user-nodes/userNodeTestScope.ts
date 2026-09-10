import type { OracleUniverse, ScopeReadiness, ScopeRequirement, ScopeSelection, ScopeV1Contract } from '../workflow/editor/contracts/scopeV1'
import type { UserNodeInput } from './types'

export function requirementsFromInputs(inputs: UserNodeInput[]): ScopeRequirement[] {
  const rows = inputs.flatMap((input) => {
    if (!['Curve', 'DataFrame', 'Dataset', 'Well'].includes(input.type)) return []
    return [
      ...input.requirements.measurements.map((value) => ({ axis: 'measurement' as const, value })),
      ...input.requirements.curve_names.map((value) => ({ axis: 'mnemonic' as const, value })),
    ]
  })
  return rows
    .filter((item) => item.value.trim())
    .map((item) => ({ ...item, value: item.value.trim(), source: 'user_node_hint' as const }))
    .filter((item, index, list) => list.findIndex((next) => next.axis === item.axis && next.value === item.value) === index)
}

export function buildUserNodeScope(
  universe: OracleUniverse | null,
  requirements: ScopeRequirement[],
  selection: ScopeSelection,
  readiness: ScopeReadiness,
): ScopeV1Contract | null {
  const requirement = requirements[0]
  if (!universe || !requirement) return null
  const datasetTypes = new Map(universe.dataset_groups.flatMap((group) => (
    group.instances.map((inst) => [inst.dataset_id, group.dataset_type] as const)
  )))
  const selectedZones = selectedZonesByWell(universe, selection)
  const resolved = universe.curve_groups
    .filter((group) => group.satisfies_requirement && selection.curve_name_filter.includes(group.curve_name))
    .flatMap((group) => group.instances
      .filter((inst) => selection.well_ids.includes(inst.well_id))
      .filter((inst) => selection.dataset_name_filter.includes(inst.dataset_name))
      .filter((inst) => selection.interval.mode !== 'zones' || selectedZones.has(inst.well_id))
      .map((inst) => ({
        well_id: inst.well_id,
        well_name: universe.wells.find((well) => well.well_id === inst.well_id)?.well_name ?? '',
        dataset_id: inst.dataset_id,
        dataset_name: inst.dataset_name,
        dataset_type: datasetTypes.get(inst.dataset_id),
        curve_id: inst.curve_id,
        curve_name: group.curve_name,
        measurement: group.measurement,
        point_count: inst.point_count,
        depth_range_md: [inst.depth_min_md, inst.depth_max_md] as [number, number],
        zones: selectedZones.get(inst.well_id) ?? [],
        requirement: matchRequirement(group.curve_name, group.measurement, requirements),
      })))
  return {
    contract_version: requirements.length > 1 ? '1.1' : '1.0',
    node: 'scope',
    emitted_at: new Date().toISOString(),
    requirement,
    requirements,
    selection,
    resolved,
    readiness,
    summary: `${resolved.length} selected curve${resolved.length === 1 ? '' : 's'}`,
  }
}

function selectedZonesByWell(universe: OracleUniverse, selection: ScopeSelection) {
  const map = new Map<string, ScopeV1Contract['resolved'][number]['zones']>()
  if (selection.interval.mode !== 'zones') return map
  for (const zone of universe.zones.filter((item) => selection.interval.zone_ids.includes(item.zone_id))) {
    const values = map.get(zone.well_id) ?? []
    values.push({ zone_id: zone.zone_id, zone_name: zone.zone_name, top_md: zone.top_md, base_md: zone.base_md })
    map.set(zone.well_id, values)
  }
  return map
}

function matchRequirement(curve: string, measurement: string, requirements: ScopeRequirement[]) {
  return requirements.find((req) => (
    (req.axis === 'measurement' && req.value.toLowerCase() === measurement.toLowerCase()) ||
    (req.axis === 'mnemonic' && req.value.toLowerCase() === curve.toLowerCase())
  )) ?? requirements[0]
}

import type { ScopeRequirement, ScopeV1Contract, OracleUniverse } from '../../workflow/contracts/scopeV1'
import type { UserNodeInput } from './types'

export function requirementsFromInputs(inputs: UserNodeInput[]): ScopeRequirement[] {
  const rows = inputs.flatMap((input) => {
    if (!['Curve', 'DataFrame', 'Dataset', 'Well'].includes(input.type)) return []
    const req = input.requirements
    return [
      ...req.measurements.map((value) => ({ axis: 'measurement' as const, value })),
      ...req.curve_names.map((value) => ({ axis: 'mnemonic' as const, value })),
    ]
  })
  return unique(rows.filter((item) => item.value.trim()).map((item) => ({
    ...item,
    value: item.value.trim(),
    source: 'user_node_hint' as const,
  })))
}

export function buildUserNodeScope(
  universe: OracleUniverse | null,
  requirements: ScopeRequirement[],
): ScopeV1Contract | null {
  const requirement = requirements[0]
  if (!universe || !requirement) return null
  const datasetTypes = new Map(universe.dataset_groups.flatMap((group) => (
    group.instances.map((inst) => [inst.dataset_id, group.dataset_type] as const)
  )))
  const resolved = universe.curve_groups
    .filter((group) => group.satisfies_requirement)
    .flatMap((group) => group.instances.map((inst) => ({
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
      zones: [],
      requirement: matchRequirement(group.curve_name, group.measurement, requirements),
    })))
  return {
    contract_version: requirements.length > 1 ? '1.1' : '1.0',
    node: 'scope',
    emitted_at: new Date().toISOString(),
    requirement,
    requirements,
    selection: {
      well_ids: uniqueValues(resolved.map((row) => row.well_id)),
      dataset_name_filter: uniqueValues(resolved.map((row) => row.dataset_name)),
      curve_name_filter: uniqueValues(resolved.map((row) => row.curve_name)),
      interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
    },
    resolved,
    readiness: {
      status: resolved.length > 0 ? 'ready' : 'blocked',
      blockers: resolved.length > 0 ? [] : ['No matching curves found.'],
      warnings: [],
    },
    summary: `${resolved.length} curve${resolved.length === 1 ? '' : 's'} ready for test run`,
  }
}

function matchRequirement(curve: string, measurement: string, requirements: ScopeRequirement[]) {
  return requirements.find((req) => (
    (req.axis === 'measurement' && req.value.toLowerCase() === measurement.toLowerCase()) ||
    (req.axis === 'mnemonic' && req.value.toLowerCase() === curve.toLowerCase())
  )) ?? requirements[0]
}

function unique(items: ScopeRequirement[]) {
  return items.filter((item, index, list) => (
    list.findIndex((next) => next.axis === item.axis && next.value === item.value) === index
  ))
}

const uniqueValues = (items: string[]) => Array.from(new Set(items))

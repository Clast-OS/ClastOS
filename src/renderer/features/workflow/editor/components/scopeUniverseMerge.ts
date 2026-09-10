import type { OracleUniverse } from '../contracts/scopeV1'

export function mergeUniverses(items: OracleUniverse[]): OracleUniverse | null {
  if (items.length === 0) return null
  const wells = new Map<string, OracleUniverse['wells'][number]>()
  const datasets = new Map<string, OracleUniverse['dataset_groups'][number]>()
  const curves = new Map<string, OracleUniverse['curve_groups'][number]>()
  const zones = new Map<string, OracleUniverse['zones'][number]>()
  for (const universe of items) {
    universe.wells.forEach((item) => wells.set(item.well_id, mergeFlag(wells.get(item.well_id), item)))
    universe.dataset_groups.forEach((item) => mergeDataset(datasets, item))
    universe.curve_groups.forEach((item) => mergeCurve(curves, item))
    universe.zones.forEach((item) => zones.set(item.zone_id, mergeFlag(zones.get(item.zone_id), item)))
  }
  const merged = {
    requirement: items[0].requirement,
    fetched_at: items[0].fetched_at,
    wells: Array.from(wells.values()),
    dataset_groups: Array.from(datasets.values()),
    curve_groups: Array.from(curves.values()),
    zones: Array.from(zones.values()),
    stats: items[0].stats,
  }
  return { ...merged, stats: stats(merged) }
}

function mergeDataset(map: Map<string, OracleUniverse['dataset_groups'][number]>, item: OracleUniverse['dataset_groups'][number]) {
  const current = map.get(item.dataset_name)
  if (!current) {
    map.set(item.dataset_name, { ...item, instances: [...item.instances] })
    return
  }
  current.satisfies_requirement ||= item.satisfies_requirement
  current.instances = uniqueBy([...current.instances, ...item.instances], (inst) => inst.dataset_id)
  current.well_count = new Set(current.instances.map((inst) => inst.well_id)).size
}

function mergeCurve(map: Map<string, OracleUniverse['curve_groups'][number]>, item: OracleUniverse['curve_groups'][number]) {
  const current = map.get(item.curve_name)
  if (!current) {
    map.set(item.curve_name, { ...item, instances: [...item.instances] })
    return
  }
  current.satisfies_requirement ||= item.satisfies_requirement
  current.instances = uniqueBy([...current.instances, ...item.instances], (inst) => inst.curve_id)
  current.instance_count = current.instances.length
  current.well_count = new Set(current.instances.map((inst) => inst.well_id)).size
}

function mergeFlag<T extends { satisfies_requirement: boolean }>(left: T | undefined, right: T): T {
  return left ? { ...left, satisfies_requirement: left.satisfies_requirement || right.satisfies_requirement } : right
}

function uniqueBy<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>()
  return items.filter((item) => {
    const value = key(item)
    if (seen.has(value)) return false
    seen.add(value)
    return true
  })
}

function stats(universe: Omit<OracleUniverse, 'stats'>): OracleUniverse['stats'] {
  return {
    total_wells: universe.wells.length,
    matching_wells: universe.wells.filter((item) => item.satisfies_requirement).length,
    total_dataset_groups: universe.dataset_groups.length,
    matching_dataset_groups: universe.dataset_groups.filter((item) => item.satisfies_requirement).length,
    total_curve_groups: universe.curve_groups.length,
    matching_curve_groups: universe.curve_groups.filter((item) => item.satisfies_requirement).length,
    total_zones: universe.zones.length,
    zones_with_overlap: universe.zones.filter((item) => item.satisfies_requirement).length,
  }
}

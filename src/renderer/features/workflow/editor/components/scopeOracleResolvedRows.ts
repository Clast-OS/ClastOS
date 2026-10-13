import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1';
import { matchingRequirementIndex } from './scopeOracleRequirements';

export function resolveScopeRows(
  universe: OracleUniverse,
  selection: ScopeSelection,
  requirements: ScopeRequirement[],
) {
  const datasetTypes = new Map(universe.dataset_groups.flatMap((group) =>
    group.instances.map((item) => [item.dataset_id, group.dataset_type] as const)
  ));
  const selectedZones: Record<string, typeof universe.zones> = {};
  if (selection.interval.mode === 'zones') {
    for (const zone of universe.zones) {
      if (!selection.interval.zone_ids.includes(zone.zone_id)) continue;
      selectedZones[zone.well_id] ??= [];
      selectedZones[zone.well_id].push(zone);
    }
  }
  const resolved = [];
  for (const group of universe.curve_groups) {
    if (!selection.curve_name_filter.includes(group.curve_name) || !group.satisfies_requirement) continue;
    for (const item of group.instances) {
      if (!selection.well_ids.includes(item.well_id)) continue;
      if (selection.dataset_name_filter.length > 0 && !selection.dataset_name_filter.includes(item.dataset_name)) continue;
      const well = universe.wells.find((entry) => entry.well_id === item.well_id);
      const requirementIndex = matchingRequirementIndex(group.curve_name, group.measurement, requirements);
      resolved.push({
        well_id: item.well_id,
        well_name: well?.well_name || '',
        dataset_id: item.dataset_id,
        dataset_name: item.dataset_name,
        dataset_type: datasetTypes.get(item.dataset_id),
        curve_id: item.curve_id,
        curve_name: group.curve_name,
        measurement: group.measurement,
        point_count: item.point_count,
        depth_range_md: [item.depth_min_md, item.depth_max_md] as [number, number],
        requirement: requirementIndex >= 0 ? requirements[requirementIndex] : undefined,
        requirement_index: requirementIndex >= 0 ? requirementIndex : undefined,
        zones: (selectedZones[item.well_id] || []).map((zone) => ({
          zone_id: zone.zone_id, zone_name: zone.zone_name, top_md: zone.top_md, base_md: zone.base_md,
        })),
      });
    }
  }
  return resolved;
}

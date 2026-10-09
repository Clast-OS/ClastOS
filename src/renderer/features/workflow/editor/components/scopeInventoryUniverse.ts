import type { Well } from '../../../project-browser/types'
import type { OracleUniverse } from '../contracts/scopeV1'

/**
 * Whole-database fallback universe built from the live project inventory.
 * Used when a Scope is connected but carries zero requirements (agnostic
 * downstream like QC Audit): every well, dataset, and curve is visible and
 * satisfying, so the Scope never blocks for lack of requirements. Depths are
 * unknown from inventory alone (0) — backend runs re-resolve real ranges.
 */
export function buildInventoryUniverse(wells: Well[]): OracleUniverse | null {
  if (wells.length === 0) return null
  const datasetGroups = new Map<
    string,
    { dataset_name: string; dataset_type: string; instances: OracleUniverse['dataset_groups'][number]['instances'] }
  >()
  for (const well of wells) {
    for (const dataset of well.datasets) {
      const entry = datasetGroups.get(dataset.name) ?? { dataset_name: dataset.name, dataset_type: dataset.dataset_type, instances: [] }
      entry.instances.push({ dataset_id: dataset.id, well_id: well.well_id })
      datasetGroups.set(dataset.name, entry)
    }
  }
  const datasets = [...datasetGroups.values()].map((group) => ({
    ...group,
    well_count: new Set(group.instances.map((item) => item.well_id)).size,
    satisfies_requirement: true,
  }))
  const curveGroups = new Map<
    string,
    { curve_name: string; measurement: string; instances: OracleUniverse['curve_groups'][number]['instances'] }
  >()
  for (const well of wells) {
    for (const dataset of well.datasets) {
      for (const curve of dataset.curves) {
        const entry = curveGroups.get(curve.name) ?? { curve_name: curve.name, measurement: curve.measurement ?? '', instances: [] }
        entry.instances.push({
          curve_id: curve.curve_id,
          well_id: well.well_id,
          dataset_id: dataset.id,
          dataset_name: dataset.name,
          point_count: curve.point_count,
          depth_min_md: 0,
          depth_max_md: 0,
        })
        curveGroups.set(curve.name, entry)
      }
    }
  }
  const groups = [...curveGroups.values()].map((group) => ({
    ...group,
    instance_count: group.instances.length,
    well_count: new Set(group.instances.map((item) => item.well_id)).size,
    satisfies_requirement: true,
  }))
  return {
    requirement: { axis: 'measurement', value: '' },
    fetched_at: new Date().toISOString(),
    wells: wells.map((well) => ({
      well_id: well.well_id,
      well_name: well.well_name,
      field: well.field ?? '',
      operator: well.operator ?? '',
      satisfies_requirement: true,
      matching_curve_count: well.datasets.reduce((sum, dataset) => sum + dataset.curves.length, 0),
    })),
    dataset_groups: datasets,
    curve_groups: groups,
    zones: [],
    stats: {
      total_wells: wells.length,
      matching_wells: wells.length,
      total_dataset_groups: datasets.length,
      matching_dataset_groups: datasets.length,
      total_curve_groups: groups.length,
      matching_curve_groups: groups.length,
      total_zones: 0,
      zones_with_overlap: 0,
    },
  }
}

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { OracleUniverse, ScopeSelection } from '../contracts/scopeV1'
import { buildScopeOracleOutputs } from './scopeOracleOutputs'

const selection: ScopeSelection = {
  well_ids: ['well-0'],
  dataset_name_filter: ['Raw LAS'],
  curve_name_filter: ['GR'],
  interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
}

const universe: OracleUniverse = {
  requirement: { axis: 'measurement', value: '' },
  fetched_at: '2026-05-09T00:00:00.000Z',
  wells: [{ well_id: 'well-0', well_name: 'A', field: 'F', operator: 'O', satisfies_requirement: true, matching_curve_count: 1 }],
  dataset_groups: [{ dataset_name: 'Raw LAS', dataset_type: 'las', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'dataset-0', well_id: 'well-0' }] }],
  curve_groups: [{ curve_name: 'GR', measurement: 'gamma_ray', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'curve-0', well_id: 'well-0', dataset_id: 'dataset-0', dataset_name: 'Raw LAS', point_count: 10, depth_min_md: 1000, depth_max_md: 1100 }] }],
  zones: [],
  stats: { total_wells: 1, matching_wells: 1, total_dataset_groups: 1, matching_dataset_groups: 1, total_curve_groups: 1, matching_curve_groups: 1, total_zones: 0, zones_with_overlap: 0 },
}

const readiness = { status: 'ready' as const, blockers: [], warnings: [] }

describe('buildScopeOracleOutputs whole-database mode', () => {
  it('emits selected inventory rows with no requirement filter', () => {
    const outputs = buildScopeOracleOutputs(universe, selection, null, [], readiness, true)
    expect(outputs).not.toBeNull()
    expect(outputs?.scope.requirements).toEqual([])
    expect(outputs?.scope.requirement).toMatchObject({ axis: 'measurement', value: '' })
    expect(outputs?.scope.resolved).toHaveLength(1)
    expect(outputs?.scope.resolved[0]).toMatchObject({ curve_id: 'curve-0', measurement: 'gamma_ray' })
    expect(outputs?.wells).toEqual([{ well_id: 'well-0', well_name: 'A' }])
  })

  it('still returns null for empty requirements outside whole-database mode', () => {
    expect(buildScopeOracleOutputs(universe, selection, null, [], readiness, false)).toBeNull()
    expect(buildScopeOracleOutputs(null, selection, null, [], readiness, true)).toBeNull()
  })
})

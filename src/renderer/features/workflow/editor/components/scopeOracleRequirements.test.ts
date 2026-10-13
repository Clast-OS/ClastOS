import { describe, expect, it } from 'vitest'
import { matchingRequirement, matchingRequirementIndex } from './scopeOracleRequirements'
import { resolveScopeRows } from './scopeOracleResolvedRows'
import { resolvePhitRows } from './resolvePhitRows'
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1'
import type { Workflow } from '../types'

const requirements: ScopeRequirement[] = [
  { axis: 'measurement', value: 'bulk_density', source: 'phit_hint' },
  { axis: 'measurement', value: 'neutron_porosity', source: 'phit_hint' },
]

describe('matchingRequirement', () => {
  it('matches by measurement and mnemonic, case-insensitively', () => {
    expect(matchingRequirementIndex('RHOB', 'bulk_density', requirements)).toBe(0)
    expect(matchingRequirementIndex('NPHI', 'neutron_porosity', requirements)).toBe(1)
    expect(matchingRequirement('RHOB', 'bulk_density', requirements)).toEqual(requirements[0])
  })

  it('leaves unrelated curves untagged instead of falling back to index 0', () => {
    expect(matchingRequirementIndex('GR', 'gamma_ray', requirements)).toBe(-1)
    expect(matchingRequirement('GR', 'gamma_ray', requirements)).toBeUndefined()
  })
})

describe('PHIT curve resolution with a stale gamma selection', () => {
  const universe: OracleUniverse = {
    requirement: { axis: 'measurement', value: 'bulk_density' },
    fetched_at: '2026-01-01T00:00:00.000Z',
    wells: [{ well_id: 'w1', well_name: 'Well 1', field: '', operator: '', satisfies_requirement: true, matching_curve_count: 3 }],
    dataset_groups: [{ dataset_name: 'Main', dataset_type: 'log', well_count: 1, satisfies_requirement: true, instances: [{ dataset_id: 'd1', well_id: 'w1' }] }],
    curve_groups: [
      { curve_name: 'GR', measurement: 'gamma_ray', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'c-gr', well_id: 'w1', dataset_id: 'd1', dataset_name: 'Main', point_count: 10, depth_min_md: 1000, depth_max_md: 1005 }] },
      { curve_name: 'RHOB', measurement: 'bulk_density', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'c-den', well_id: 'w1', dataset_id: 'd1', dataset_name: 'Main', point_count: 10, depth_min_md: 1000, depth_max_md: 1005 }] },
      { curve_name: 'NPHI', measurement: 'neutron_porosity', instance_count: 1, well_count: 1, satisfies_requirement: true, instances: [{ curve_id: 'c-neu', well_id: 'w1', dataset_id: 'd1', dataset_name: 'Main', point_count: 10, depth_min_md: 1000, depth_max_md: 1005 }] },
    ],
    zones: [],
    stats: { total_wells: 1, matching_wells: 1, total_dataset_groups: 1, matching_dataset_groups: 1, total_curve_groups: 3, matching_curve_groups: 3, total_zones: 0, zones_with_overlap: 0 },
  }
  const selection: ScopeSelection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['GR', 'RHOB', 'NPHI'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }

  it('tags the gamma curve with no requirement so matchers fall back to its measurement', () => {
    const rows = resolveScopeRows(universe, { ...selection, curve_name_filter: [...selection.curve_name_filter] }, requirements)
    const gamma = rows.find((row) => row.curve_name === 'GR')
    expect(gamma?.requirement).toBeUndefined()
    expect(gamma?.requirement_index).toBeUndefined()
    expect(rows.find((row) => row.curve_name === 'RHOB')?.requirement).toEqual(requirements[0])
    expect(rows.find((row) => row.curve_name === 'NPHI')?.requirement).toEqual(requirements[1])
  })

  it('never picks a gamma curve as the PHIT density input', () => {
    const rows = resolveScopeRows(universe, { ...selection, curve_name_filter: [...selection.curve_name_filter] }, requirements)
    const workflow: Workflow = {
      id: 'workflow_1', name: 'Workflow',
      nodes: [
        { id: 'scope_1', type: 'scope', position: { x: 0, y: 0 }, widthPx: 360, config: { selection, requirements }, executionMode: 'eager', status: 'done', error: null, outputs: { scope: { contract_version: '1.1', node: 'scope', emitted_at: '2026-01-01T00:00:00.000Z', requirement: requirements[0], requirements, selection, resolved: rows, readiness: { status: 'ready', blockers: [], warnings: [] }, summary: 'ready' } }, outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }, canvasState: 'none', canvasId: null, lastExecutedAt: null },
        { id: 'phit_1', type: 'phit', position: { x: 1, y: 0 }, widthPx: 360, config: {}, executionMode: 'eager', status: 'idle', error: null, outputs: {}, outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }, canvasState: 'none', canvasId: null, lastExecutedAt: null },
      ],
      edges: [{ id: 'edge_1', sourceNodeId: 'scope_1', sourcePortId: 'scope', targetNodeId: 'phit_1', targetPortId: 'scope' }],
      lastNodeWidthPx: 360, globalExecutionMode: 'eager', createdAt: 0, modifiedAt: 0,
    }
    expect(resolvePhitRows(workflow, 'phit_1', [])).toEqual([
      { key: 'w1:full', wellId: 'w1', wellName: 'Well 1', zoneName: 'Full interval', topMd: null, baseMd: null, densityCurveId: 'c-den', densityCurveName: 'RHOB', neutronCurveId: 'c-neu', neutronCurveName: 'NPHI' },
    ])
  })
})

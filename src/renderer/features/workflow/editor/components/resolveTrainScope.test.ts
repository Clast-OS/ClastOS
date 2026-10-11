import { describe, expect, it } from 'vitest'
import { resolveTrainScope, syncFeaturesFromScope } from './resolveTrainScope'
import type { Workflow } from '../types'
import type { Well } from '../../../project-browser/types'

const wells = [
  {
    well_id: 'w1',
    well_name: 'A-1',
    datasets: [{ id: 'd1', name: 'Raw LAS', dataset_type: 'las', curves: [] }],
  },
  {
    well_id: 'w2',
    well_name: 'B-1',
    datasets: [{ id: 'd2', name: 'Raw LAS', dataset_type: 'las', curves: [] }],
  },
] as Well[]

const scopeNode = (config: Record<string, unknown>, outputs?: Record<string, unknown>) => ({
  id: 'scope',
  type: 'scope',
  config,
  outputs,
})

const workflow = (scope: ReturnType<typeof scopeNode>): Workflow =>
  ({
    nodes: [scope, { id: 'train', type: 'ml_train_regressor', config: {} }],
    edges: [{ id: 'e1', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'train', targetPortId: 'scope' }],
  }) as Workflow

const contract = (selection: unknown, resolved: unknown[]) => ({ selection, requirements: [], resolved })

describe('resolveTrainScope', () => {
  it('reports unconnected when no scope feeds the train node', () => {
    const result = resolveTrainScope({ nodes: [], edges: [] } as unknown as Workflow, 'train', wells)
    expect(result).toEqual({ connected: false, fromRun: false, wells: [], measurements: [], curves: [], wellCurves: [] })
  })

  it('reads wells and measurements from a fresh scope run', () => {
    const selection = { well_ids: ['w1', 'w2'] }
    const resolved = [
      { well_id: 'w1', well_name: 'A-1', dataset_id: 'd1', dataset_name: 'Raw LAS', curve_name: 'RHOB', measurement: 'bulk_density', requirement: { axis: 'measurement', value: 'bulk_density' } },
      { well_id: 'w2', well_name: 'B-1', dataset_id: 'd2', dataset_name: 'Raw LAS', curve_name: 'DT', measurement: '', requirement: { axis: 'mnemonic', value: 'DT' } },
    ]
    const result = resolveTrainScope(
      workflow(scopeNode({ selection, requirements: [] }, { scope: contract(selection, resolved) })),
      'train',
      wells,
    )
    expect(result.connected).toBe(true)
    expect(result.fromRun).toBe(true)
    expect(result.wells).toEqual([
      { wellId: 'w1', wellName: 'A-1' },
      { wellId: 'w2', wellName: 'B-1' },
    ])
    expect(result.measurements.map((item) => `${item.axis}:${item.value}`)).toEqual([
      'measurement:bulk_density',
      'mnemonic:RHOB',
      'mnemonic:DT',
    ])
  })

  it('finds the Scope node upstream when the model edge is wired first', () => {
    const selection = { well_ids: ['w1'] }
    const resolved = [{ well_id: 'w1', well_name: 'A-1', curve_name: 'GR', measurement: 'gamma_ray', requirement: { axis: 'measurement', value: 'gamma_ray' } }]
    // Edge order matters here: the Train→Predict model edge targets 'predict'
    // before the Scope→Predict scope edge.
    const result = resolveTrainScope(
      {
        nodes: [
          scopeNode({ selection, requirements: [] }, { scope: contract(selection, resolved) }),
          { id: 'train', type: 'ml_train_regressor', config: {} },
          { id: 'predict', type: 'ml_predict', config: {} },
        ],
        edges: [
          { id: 'e1', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'train', targetPortId: 'scope' },
          { id: 'e2', sourceNodeId: 'train', sourcePortId: 'model', targetNodeId: 'predict', targetPortId: 'model' },
          { id: 'e3', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'predict', targetPortId: 'scope' },
        ],
      } as unknown as Workflow,
      'predict',
      wells,
    )
    expect(result.connected).toBe(true)
    expect(result.fromRun).toBe(true)
    expect(result.wells).toEqual([{ wellId: 'w1', wellName: 'A-1' }])
  })

  it('falls back to scope config when the run is stale', () => {
    const stale = { well_ids: ['w1'] }
    const resolved = [{ well_id: 'w1', well_name: 'A-1', curve_name: 'RHOB', measurement: 'bulk_density', requirement: { axis: 'measurement', value: 'bulk_density' } }]
    const live = { well_ids: ['w1', 'w2'], curve_name_filter: ['GR', 'DT'] }
    const requirements = [{ axis: 'measurement', value: 'gamma_ray' }]
    const result = resolveTrainScope(
      workflow(scopeNode({ selection: live, requirements }, { scope: contract(stale, resolved) })),
      'train',
      wells,
    )
    expect(result.fromRun).toBe(false)
    expect(result.wells).toEqual([
      { wellId: 'w1', wellName: 'A-1' },
      { wellId: 'w2', wellName: 'B-1' },
    ])
    expect(result.measurements).toEqual([{ axis: 'measurement', value: 'gamma_ray' }])
    expect(result.curves).toEqual([
      { name: 'GR', measurement: null },
      { name: 'DT', measurement: null },
    ])
  })

  it('reports resolved curve names after a fresh run', () => {
    const selection = { well_ids: ['w1'], curve_name_filter: ['GR', 'DT'] }
    const resolved = [
      { well_id: 'w1', well_name: 'A-1', dataset_id: 'd1', dataset_name: 'Raw LAS', curve_name: 'GR', measurement: 'gamma_ray', requirement: { axis: 'measurement', value: 'gamma_ray' } },
      { well_id: 'w1', well_name: 'A-1', dataset_id: 'd1', dataset_name: 'Raw LAS', curve_name: 'DT', measurement: '', requirement: { axis: 'mnemonic', value: 'DT' } },
    ]
    const result = resolveTrainScope(
      workflow(scopeNode({ selection, requirements: [] }, { scope: contract(selection, resolved) })),
      'train',
      wells,
    )
    expect(result.fromRun).toBe(true)
    expect(result.curves).toEqual([
      { name: 'GR', measurement: 'gamma_ray' },
      { name: 'DT', measurement: null },
    ])
    expect(result.wellCurves).toEqual([
      { wellId: 'w1', wellName: 'A-1', curves: ['GR', 'DT'], datasets: [{ datasetId: 'd1', datasetName: 'Raw LAS' }] },
    ])
  })

  it('carries the scope datasets per well before the first run', () => {
    const selection = { well_ids: ['w1', 'w2'], dataset_name_filter: ['Raw LAS'], curve_name_filter: ['GR'] }
    const result = resolveTrainScope(
      workflow(scopeNode({ selection, requirements: [] })),
      'train',
      wells,
    )
    expect(result.fromRun).toBe(false)
    expect(result.wellCurves).toEqual([
      { wellId: 'w1', wellName: 'A-1', curves: ['GR'], datasets: [{ datasetId: 'd1', datasetName: 'Raw LAS' }] },
      { wellId: 'w2', wellName: 'B-1', curves: ['GR'], datasets: [{ datasetId: 'd2', datasetName: 'Raw LAS' }] },
    ])
  })
})

describe('syncFeaturesFromScope', () => {
  const curves = [
    { name: 'GR', measurement: 'gamma_ray' },
    { name: 'DT', measurement: 'compressional_dt' },
    { name: 'RHOB', measurement: 'bulk_density' },
    { name: 'GR', measurement: 'gamma_ray' },
  ]
  it('adopts scope measurements minus the target and its measurement', () => {
    expect(syncFeaturesFromScope(curves, ['DT', 'compressional_dt'])).toEqual(['gamma_ray', 'bulk_density'])
    expect(syncFeaturesFromScope(curves, ['DT'])).toEqual(['gamma_ray', 'compressional_dt', 'bulk_density'])
    expect(syncFeaturesFromScope([], ['DT'])).toEqual([])
  })
})

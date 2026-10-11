import { describe, expect, it } from 'vitest'
import {
  buildInventoryMeasurementMap,
  measurementForName,
  repairFeaturesToMeasurements,
} from './trainFeatureRepair'
import type { Well } from '../../../project-browser/types'

const wells = [
  {
    well_id: 'w1',
    well_name: 'L05-06',
    datasets: [
      {
        id: 'd1',
        name: 'Raw LAS',
        dataset_type: 'las',
        curves: [
          { curve_id: 'c1', name: 'GR', curve_type: 'log', point_count: 10, measurement: 'gamma_ray' },
          { curve_id: 'c2', name: 'NPHI', curve_type: 'log', point_count: 10, measurement: 'neutron_porosity' },
        ],
      },
    ],
  },
  {
    well_id: 'w2',
    well_name: 'L05-07',
    datasets: [
      {
        id: 'd2',
        name: 'Raw LAS',
        dataset_type: 'las',
        curves: [
          { curve_id: 'c3', name: 'GR_1', curve_type: 'log', point_count: 10, measurement: 'gamma_ray' },
          { curve_id: 'c4', name: 'RHOB', curve_type: 'log', point_count: 10, measurement: 'bulk_density' },
        ],
      },
    ],
  },
] as unknown as Well[]

describe('trainFeatureRepair', () => {
  it('maps per-well mnemonics to one shared measurement', () => {
    const map = buildInventoryMeasurementMap(wells, [])
    expect(measurementForName(map, 'GR')).toBe('gamma_ray')
    expect(measurementForName(map, 'GR_1')).toBe('gamma_ray')
    expect(measurementForName(map, 'NPHI')).toBe('neutron_porosity')
  })

  it('resolves versioned mnemonics through the base name', () => {
    const map = buildInventoryMeasurementMap(wells, ['w1'])
    // w2 scoped out: GR_1 has no direct entry, falls back to GR's measurement
    expect(measurementForName(map, 'GR_1')).toBe('gamma_ray')
  })

  it('leaves measurement names and unknowns untouched', () => {
    const map = buildInventoryMeasurementMap(wells, [])
    expect(measurementForName(map, 'gamma_ray')).toBeNull()
    expect(measurementForName(map, 'SOMETHING_ELSE')).toBeNull()
  })

  it('repairs the reported failure: [GR, NPHI, RHOB, GR_1] collapses GR/GR_1', () => {
    const map = buildInventoryMeasurementMap(wells, [])
    const { repaired, changed } = repairFeaturesToMeasurements(['GR', 'NPHI', 'RHOB', 'GR_1'], map)
    expect(changed).toBe(true)
    expect(repaired).toEqual(['gamma_ray', 'neutron_porosity', 'bulk_density'])
  })

  it('reports no change when features already name measurements', () => {
    const map = buildInventoryMeasurementMap(wells, [])
    const { repaired, changed } = repairFeaturesToMeasurements(['gamma_ray', 'bulk_density'], map)
    expect(changed).toBe(false)
    expect(repaired).toEqual(['gamma_ray', 'bulk_density'])
  })
})

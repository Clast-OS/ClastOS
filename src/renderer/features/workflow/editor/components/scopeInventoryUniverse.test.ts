// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { Well } from '../../../project-browser/types'
import { buildInventoryUniverse } from './scopeInventoryUniverse'

function well(id: string, name: string): Well {
  return {
    well_id: id,
    well_name: name,
    field: 'Field',
    operator: 'Operator',
    datasets: [
      {
        id: `ds-${id}`,
        name: 'Raw LAS',
        dataset_type: 'las',
        curves: [
          { curve_id: `c-gr-${id}`, name: 'GR', curve_type: 'log', point_count: 10, measurement: 'gamma_ray' },
          { curve_id: `c-rt-${id}`, name: 'RT', curve_type: 'log', point_count: 8, measurement: 'deep_resistivity' },
        ],
      },
    ],
  }
}

describe('buildInventoryUniverse', () => {
  it('returns null when the project holds no wells', () => {
    expect(buildInventoryUniverse([])).toBeNull()
  })

  it('exposes every well, dataset, and curve as satisfying', () => {
    const universe = buildInventoryUniverse([well('w1', 'A-1'), well('w2', 'B-1')])
    expect(universe).not.toBeNull()
    expect(universe?.wells.map((item) => item.well_name)).toEqual(['A-1', 'B-1'])
    expect(universe?.wells.every((item) => item.satisfies_requirement)).toBe(true)
    expect(universe?.dataset_groups).toHaveLength(1)
    expect(universe?.dataset_groups[0]).toMatchObject({ dataset_name: 'Raw LAS', well_count: 2 })
    expect(universe?.dataset_groups[0]?.instances).toHaveLength(2)
    expect(universe?.curve_groups.map((item) => item.curve_name).sort()).toEqual(['GR', 'RT'])
    expect(universe?.curve_groups.every((item) => item.satisfies_requirement)).toBe(true)
    expect(universe?.stats).toMatchObject({
      total_wells: 2,
      matching_wells: 2,
      total_curve_groups: 2,
      matching_curve_groups: 2,
    })
    const gr = universe?.curve_groups.find((item) => item.curve_name === 'GR')
    expect(gr?.well_count).toBe(2)
    expect(gr?.instances).toHaveLength(2)
  })
})

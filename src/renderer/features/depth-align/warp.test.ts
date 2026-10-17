/**
 * Tie-point warp tests — mirror of `backend/tests/test_depth_align_warp.py`.
 *
 * Every numeric vector here also exists in the Python test file; if one side
 * changes, change both. A divergence between preview and saved output would
 * be invisible until a user measures the saved curve.
 */
import { describe, expect, it } from 'vitest'
import { extendWarpedDepths, mapRefToTargetDepth, mapTargetToRefDepth, prepareTiePoints, warpTargetToReference } from './warp'

describe('warpTargetToReference', () => {
  it('applies a constant shift for a single tie point', () => {
    const warped = warpTargetToReference(
      [1000, 1002, 1004],
      [998, 1000, 1002],
      [10, 20, 30],
      [{ refDepth: 1000, tgtDepth: 998 }],
    )
    expect(warped).toEqual([10, 20, 30])
  })

  it('interpolates between two tie points', () => {
    const warped = warpTargetToReference(
      [1000, 1005, 1010],
      [1000, 1014],
      [0, 14],
      [{ refDepth: 1000, tgtDepth: 1000 }, { refDepth: 1010, tgtDepth: 1014 }],
    )
    expect(warped).toEqual([0, 7, 14])
  })

  it('holds the nearest shift constant beyond the outer tie points', () => {
    const warped = warpTargetToReference(
      [990, 1000, 1010, 1020, 1030],
      [1000, 1010, 1018, 1026, 1036],
      [0, 10, 18, 26, 36],
      [{ refDepth: 1000, tgtDepth: 1010 }, { refDepth: 1020, tgtDepth: 1026 }],
    )
    expect(warped).toEqual([0, 10, 18, 26, 36])
  })

  it('falls back to the non-null neighbour around a null sample', () => {
    const warped = warpTargetToReference(
      [1000, 1000.5, 1001, 1001.5, 1002],
      [1000, 1001, 1002],
      [5, null, 15],
      [{ refDepth: 1000, tgtDepth: 1000 }, { refDepth: 1002, tgtDepth: 1002 }],
    )
    expect(warped).toEqual([5, 5, 15, 15, 15])
  })

  it('keeps depths outside the target range null', () => {
    const warped = warpTargetToReference(
      [1000, 1002],
      [1000, 1002],
      [1, 2],
      [{ refDepth: 1000, tgtDepth: 500 }],
    )
    expect(warped).toEqual([null, null])
  })

  it('keeps partial coverage samples inside the target range', () => {
    const warped = warpTargetToReference(
      [1000, 1002, 1004],
      [1000, 1002],
      [1, 2],
      [{ refDepth: 1000, tgtDepth: 1000 }],
    )
    expect(warped).toEqual([1, 2, null])
  })

  it('interpolates non-uniform target sampling on the real depths', () => {
    const warped = warpTargetToReference(
      [1000, 1001.75],
      [1000, 1000.5, 1003],
      [0, 1, 2],
      [{ refDepth: 1000, tgtDepth: 1000 }, { refDepth: 1003, tgtDepth: 1003 }],
    )
    expect(warped).toEqual([0, 1.5])
  })

  it('cannot resample a single-sample target', () => {
    const warped = warpTargetToReference(
      [1000, 1002],
      [1000],
      [42],
      [{ refDepth: 1000, tgtDepth: 1000 }],
    )
    expect(warped).toEqual([null, null])
  })
})

describe('mapRefToTargetDepth', () => {
  const prepared = () =>
    prepareTiePoints([{ refDepth: 1000, tgtDepth: 1010 }, { refDepth: 1020, tgtDepth: 1026 }])

  it('snaps to exact tie points', () => {
    expect(mapRefToTargetDepth(1000, prepared())).toBe(1010)
  })

  it('interpolates between tie points', () => {
    expect(mapRefToTargetDepth(1005, prepared())).toBe(1014)
  })

  it('extrapolates with the outer shifts', () => {
    expect(mapRefToTargetDepth(990, prepared())).toBe(1000)
    expect(mapRefToTargetDepth(1030, prepared())).toBe(1036)
  })
})

describe('mapTargetToRefDepth', () => {
  const prepared = () =>
    prepareTiePoints([{ refDepth: 1000, tgtDepth: 1010 }, { refDepth: 1020, tgtDepth: 1026 }])

  it('inverts exact tie points', () => {
    expect(mapTargetToRefDepth(1010, prepared())).toBe(1000)
    expect(mapTargetToRefDepth(1026, prepared())).toBe(1020)
  })

  it('inverts the linear segment', () => {
    // target 1018 sits halfway between 1010 and 1026 → ref halfway 1000..1020.
    expect(mapTargetToRefDepth(1018, prepared())).toBe(1010)
  })

  it('preserves the outer shifts', () => {
    expect(mapTargetToRefDepth(1000, prepared())).toBe(990)
    expect(mapTargetToRefDepth(1036, prepared())).toBe(1030)
  })
})

describe('extendWarpedDepths', () => {
  it('extends above the reference grid when the shift moves the target deeper', () => {
    // Target sits 5 deeper: its top (1000) maps back to ref 995.
    const grid = extendWarpedDepths(
      [1000, 1001, 1002, 1003, 1004, 1005],
      [1000, 1001, 1002, 1003, 1004, 1005],
      [{ refDepth: 1000, tgtDepth: 1005 }],
    )
    expect(grid).toEqual([995, 996, 997, 998, 999, 1000, 1001, 1002, 1003, 1004, 1005])
  })

  it('extends below the reference grid when the shift moves the target shallower', () => {
    const grid = extendWarpedDepths(
      [1000, 1001, 1002, 1003, 1004, 1005],
      [1000, 1001, 1002, 1003, 1004, 1005],
      [{ refDepth: 1000, tgtDepth: 995 }],
    )
    expect(grid).toEqual([1000, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010])
  })

  it('keeps the reference grid when the mapped target stays inside it', () => {
    const refDepths = [1000, 1001, 1002, 1003, 1004, 1005]
    const grid = extendWarpedDepths(
      refDepths,
      [1002, 1003, 1004],
      [{ refDepth: 1000, tgtDepth: 1002 }],
    )
    expect(grid).toEqual(refDepths)
  })

  it('samples the extension at the reference grid step up to the mapped extent', () => {
    // The target's bottom sample (1010) maps back to ref 1012.5 through the
    // held outer shift, so the grid is subdivided at 1-unit spacing.
    const grid = extendWarpedDepths(
      [1000, 1001, 1002, 1003, 1004, 1005],
      [1000, 1002.5, 1010],
      [{ refDepth: 1000, tgtDepth: 1000 }, { refDepth: 1005, tgtDepth: 1002.5 }],
    )
    expect(grid[0]).toBe(1000)
    expect(grid[grid.length - 1]).toBe(1012.5)
    expect(grid).toHaveLength(14)
  })

  it('caps the synthesized extension samples', () => {
    const grid = extendWarpedDepths(
      [0, 1, 2],
      [0, 1],
      [{ refDepth: 0, tgtDepth: 100000 }],
    )
    expect(grid[0]).toBe(-100000)
    expect(grid[grid.length - 1]).toBe(2)
    expect(grid).toHaveLength(515)
  })
})

describe('prepareTiePoints', () => {
  it('sorts by reference depth', () => {
    const prepared = prepareTiePoints([
      { refDepth: 1020, tgtDepth: 1026 },
      { refDepth: 1000, tgtDepth: 1010 },
    ])
    expect(prepared.map((point) => point.refDepth)).toEqual([1000, 1020])
    expect(prepared.map((point) => point.tgtDepth)).toEqual([1010, 1026])
  })

  it('rejects empty tie points', () => {
    expect(() => prepareTiePoints([])).toThrow('At least one tie point is required.')
  })

  it('rejects duplicate reference depths', () => {
    expect(() => prepareTiePoints([
      { refDepth: 1000, tgtDepth: 1010 },
      { refDepth: 1000, tgtDepth: 1012 },
    ])).toThrow('strictly increasing reference depths')
  })

  it('rejects folded target depths', () => {
    expect(() => prepareTiePoints([
      { refDepth: 1000, tgtDepth: 1010 },
      { refDepth: 1020, tgtDepth: 1005 },
    ])).toThrow('strictly increasing target depths')
  })

  it('rejects non-finite depths', () => {
    expect(() => prepareTiePoints([{ refDepth: 1000, tgtDepth: Number.NaN }]))
      .toThrow('finite numbers')
  })
})

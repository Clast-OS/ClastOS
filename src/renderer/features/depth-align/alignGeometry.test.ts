import { describe, expect, it } from 'vitest'
import {
  clampAnchorDepth,
  createAnchorId,
  deriveAnchorTrendDelta,
  curvePath,
  depthToY,
  ensureUniqueAnchorIds,
  fitViewport,
  insertAnchorSorted,
  niceRange,
  panViewport,
  sumAbsShift,
  valueToX,
  yToDepth,
  zoomViewport,
} from './alignGeometry'

describe('viewport math', () => {
  it('fits a range with padding', () => {
    const viewport = fitViewport(1000, 1100)
    expect(viewport.top).toBeCloseTo(998)
    expect(viewport.base).toBeCloseTo(1102)
  })

  it('round-trips depth and y', () => {
    const viewport = fitViewport(1000, 1100)
    const y = depthToY(1050, viewport, 40, 600)
    expect(yToDepth(y, viewport, 40, 600)).toBeCloseTo(1050)
  })

  it('keeps the anchor depth under the cursor while zooming', () => {
    const viewport = { top: 1000, base: 1100 }
    const zoomed = zoomViewport(viewport, 1050, 0.5)
    expect(zoomed.base - zoomed.top).toBeCloseTo(50)
    const ratio = (1050 - zoomed.top) / (zoomed.base - zoomed.top)
    expect(ratio).toBeCloseTo(0.5)
  })

  it('clamps zoom to the minimum span', () => {
    const viewport = { top: 1000, base: 1000.2 }
    const zoomed = zoomViewport(viewport, 1000.1, 0.01)
    expect(zoomed.base - zoomed.top).toBeCloseTo(0.5)
  })

  it('pans without changing the span', () => {
    expect(panViewport({ top: 1000, base: 1100 }, 25)).toEqual({ top: 1025, base: 1125 })
  })
})

describe('value mapping', () => {
  it('maps min and max to the track edges', () => {
    expect(valueToX(0, 0, 10, 100, 200)).toBe(100)
    expect(valueToX(10, 0, 10, 100, 200)).toBe(300)
  })

  it('centers degenerate ranges', () => {
    expect(valueToX(5, 5, 5, 100, 200)).toBe(200)
  })
})

describe('curvePath', () => {
  it('lifts the pen on nulls', () => {
    const path = curvePath([1000, 1001, 1002], [1, null, 3], { top: 1000, base: 1002 }, 0, 200, (v) => v * 10)
    expect(path.match(/M/g)).toHaveLength(2)
  })

  it('emits nothing for an all-null series', () => {
    expect(curvePath([1000], [null], { top: 1000, base: 1001 }, 0, 100, () => 0)).toBe('')
  })
})

describe('niceRange', () => {
  it('pads the data range', () => {
    expect(niceRange([0, 10])).toEqual({ min: -0.5, max: 10.5 })
  })

  it('expands degenerate ranges', () => {
    const range = niceRange([5, 5])
    expect(range.min).toBeLessThan(5)
    expect(range.max).toBeGreaterThan(5)
  })

  it('handles all-null series', () => {
    expect(niceRange([null, null])).toEqual({ min: 0, max: 1 })
  })
})

describe('anchor rules', () => {
  const anchors = [
    { id: 'a1', refDepth: 1000, tgtDepth: 1001 },
    { id: 'a2', refDepth: 1010, tgtDepth: 1012 },
    { id: 'a3', refDepth: 1020, tgtDepth: 1022 },
  ]

  it('clamps a reference drag between its neighbours', () => {
    expect(clampAnchorDepth(anchors, 1, 'ref', 1005)).toBe(1005)
    expect(clampAnchorDepth(anchors, 1, 'ref', 900)).toBeGreaterThan(1000)
    expect(clampAnchorDepth(anchors, 1, 'ref', 1100)).toBeLessThan(1020)
  })

  it('clamps a target drag between its neighbours', () => {
    expect(clampAnchorDepth(anchors, 1, 'tgt', 1011)).toBe(1011)
    expect(clampAnchorDepth(anchors, 1, 'tgt', 900)).toBeGreaterThan(1001)
  })

  it('leaves extremes free on one side', () => {
    expect(clampAnchorDepth(anchors, 0, 'ref', 500)).toBe(500)
    expect(clampAnchorDepth(anchors, 2, 'ref', 9999)).toBe(9999)
  })

  it('inserts anchors sorted by reference depth', () => {
    const inserted = insertAnchorSorted(
      [anchors[0], anchors[2]],
      { id: 'new', refDepth: 1010, tgtDepth: 1012 },
    )
    expect(inserted.map((anchor) => anchor.refDepth)).toEqual([1000, 1010, 1020])
  })

  it('summarizes the shift statistics', () => {
    const { meanAbsShift, maxAbsShift } = sumAbsShift(anchors)
    expect(meanAbsShift).toBeCloseTo(5 / 3)
    expect(maxAbsShift).toBe(2)
  })

  it('creates unique anchor ids', () => {
    expect(createAnchorId()).not.toBe(createAnchorId())
  })
})
describe('deriveAnchorTrendDelta', () => {
  it('uses the offset of the nearest upper (or at) anchor when between or above', () => {
    const anchors = [
      { refDepth: 1000, tgtDepth: 1003 }, // delta +3
      { refDepth: 1050, tgtDepth: 1060 }, // delta +10
    ]
    expect(deriveAnchorTrendDelta(anchors, 1025, 'refDepth')).toBe(3)
    expect(deriveAnchorTrendDelta(anchors, 1049, 'refDepth')).toBe(3)
    expect(deriveAnchorTrendDelta(anchors, 1050, 'refDepth')).toBe(10)
    expect(deriveAnchorTrendDelta(anchors, 1080, 'refDepth')).toBe(10)
  })

  it('uses the topmost anchor when below all', () => {
    const anchors = [
      { refDepth: 1000, tgtDepth: 1003 }, // delta +3
      { refDepth: 1050, tgtDepth: 1060 },
    ]
    expect(deriveAnchorTrendDelta(anchors, 990, 'refDepth')).toBe(3)
  })

  it('returns 0 when there are no anchors', () => {
    expect(deriveAnchorTrendDelta([], 1000, 'refDepth')).toBe(0)
  })
})
describe('ensureUniqueAnchorIds', () => {
  it('re-ids duplicate anchors so React keys stay unique', () => {
    const anchors = [
      { id: 'auto-1', refDepth: 1000, tgtDepth: 1001 },
      { id: 'auto-1', refDepth: 1010, tgtDepth: 1012 },
      { id: 'a2', refDepth: 1020, tgtDepth: 1021 },
    ]
    const next = ensureUniqueAnchorIds(anchors)
    expect(next).toHaveLength(3)
    expect(new Set(next.map((anchor) => anchor.id)).size).toBe(3)
    // Depths and order are untouched; the first occurrence keeps its id.
    expect(next.map((anchor) => anchor.refDepth)).toEqual([1000, 1010, 1020])
    expect(next[0].id).toBe('auto-1')
    expect(next[2].id).toBe('a2')
  })

  it('returns the same array when every id is unique', () => {
    const anchors = [{ id: 'a1', refDepth: 1000, tgtDepth: 1001 }]
    expect(ensureUniqueAnchorIds(anchors)).toBe(anchors)
  })

  it('treats missing ids as duplicates', () => {
    const anchors = [
      { id: '', refDepth: 1000, tgtDepth: 1001 },
      { id: '', refDepth: 1010, tgtDepth: 1012 },
    ]
    const next = ensureUniqueAnchorIds(anchors)
    expect(next.every((anchor) => anchor.id !== '')).toBe(true)
    expect(new Set(next.map((anchor) => anchor.id)).size).toBe(2)
  })
})

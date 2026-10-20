/**
 * Tests for the Optimized-DTW per-interval parameter search.
 *
 * The synthetic pair is a log-like succession of sparse sharp events
 * (gauss bumps) recorded with a *piecewise-constant* mis-tie — +15, +30 and
 * +45 depth units on the three intervals — the classic MWD vs wireline
 * datum-shift case where one global DTW parameter set cannot serve every
 * interval, and where a matcher without an anticipated shift locks onto the
 * nearest-correlating neighbour instead of the true tie. Event spacing is
 * deliberately non-uniform and events vary in width and amplitude (logs
 * never repeat on a fixed pitch), which keeps neighbour-alias shifts from
 * correlating as well as the true tie. The target amplitude differs (×3, +5)
 * so the z-normalized detection path is exercised end to end.
 */
import { describe, expect, it } from 'vitest'
import { buildCandidates, buildIntervals, optimizeDtw } from './optimizeDtw'
import { DEFAULT_DTW_OPTIMIZE_SETTINGS, DEFAULT_DTW_SETTINGS } from './types'
import type { DepthAlignDtwOptimizeSettings } from './types'

/** Deterministic pseudo-random event spacing (30-56 units), log-like. */
const BUMP_CENTERS: number[] = []
{
  let cursor = 1015
  let seed = 7
  while (cursor < 1385) {
    seed = (seed * 16807) % 2147483647
    cursor += 30 + (seed / 2147483647) * 27
    BUMP_CENTERS.push(Math.min(cursor, 1385))
  }
  void cursor
  void seed
}

/** Events vary in width and amplitude (logs never repeat perfectly), which
 * keeps neighbour-alias shifts from correlating as well as the true tie. */
function bump(depth: number, center: number, index: number): number {
  const width = 6.5 + (index % 5) * 0.8
  const amplitude = 0.8 + (index % 3) * 0.25
  return amplitude * Math.exp(-0.5 * ((depth - center) / width) ** 2)
}

/** Piecewise-constant shift: features sit deeper in the target per interval. */
function shiftAt(depth: number): number {
  if (depth < 1130) return 15
  if (depth < 1260) return 30
  return 45
}

const refDepths = Array.from({ length: 400 }, (_, i) => 1000 + i)
const refValues = refDepths.map((d) => BUMP_CENTERS.reduce((acc, c, ci) => acc + bump(d, c, ci), 0))
const tgtDepths = [...refDepths]
const tgtValues = tgtDepths.map((depth) => {
  const src = Math.round(depth - shiftAt(depth)) - 1000
  if (src < 0 || src >= refValues.length) return null
  return refValues[src] * 3 + 5
})

const fastSettings: DepthAlignDtwOptimizeSettings = {
  intervalLength: 130,
  intervalOverlap: 0.25,
  prominenceMin: 0.05,
  prominenceMax: 0.6,
  prominenceSteps: 3,
  spacingMin: 6,
  spacingMax: 14,
  spacingSteps: 2,
  windowMin: 16,
  windowMax: 32,
  windowSteps: 2,
  maxShiftMin: 80,
  maxShiftMax: 160,
  maxShiftSteps: 2,
  maxStretch: 2,
}

/** Hopeless manual AUTO-DTW settings: prominence above the signal's z-range. */
const badBaseline = { ...DEFAULT_DTW_SETTINGS, refProminence: 1.5, tgtProminence: 1.5 }

describe('buildCandidates', () => {
  it('expands the cartesian product of the tuning ranges', () => {
    const candidates = buildCandidates({ ...DEFAULT_DTW_OPTIMIZE_SETTINGS, prominenceSteps: 2, spacingSteps: 2, windowSteps: 2, maxShiftSteps: 2 })
    expect(candidates).toHaveLength(2 * 2 * 2 * 2)
    const first = candidates[0]
    expect(first.tgtProminence).toBe(first.refProminence)
    expect(first.tgtSpacing).toBe(first.refSpacing)
    expect(Math.max(...candidates.map((c) => c.maxShift))).toBeGreaterThanOrEqual(Math.min(...candidates.map((c) => c.maxShift)))
  })

  it('collapses degenerate ranges to a single candidate value', () => {
    const candidates = buildCandidates({
      ...DEFAULT_DTW_OPTIMIZE_SETTINGS,
      prominenceMin: 0.5, prominenceMax: 0.5,
      spacingMin: 10, spacingMax: 10,
      windowMin: 30, windowMax: 30,
      maxShiftMin: 100, maxShiftMax: 100,
    })
    expect(candidates).toHaveLength(1)
    expect(candidates[0].refProminence).toBe(0.5)
  })
})

describe('buildIntervals', () => {
  it('splits the grid into non-overlapping cores with padded context', () => {
    const intervals = buildIntervals(refDepths, { ...DEFAULT_DTW_OPTIMIZE_SETTINGS, intervalLength: 130, intervalOverlap: 0.25 })
    // Core span 400/130 → three cores; the 10-unit tail merges into the last.
    expect(intervals).toHaveLength(3)
    for (let i = 1; i < intervals.length; i += 1) {
      expect(intervals[i - 1].coreTo).toBeCloseTo(intervals[i].coreFrom, 6)
    }
    expect(intervals[0].padFrom).toBe(1000)
    expect(intervals[intervals.length - 1].coreTo).toBe(1399)
  })

  it('optimizes the whole grid in one pass when intervalLength is disabled', () => {
    const intervals = buildIntervals(refDepths, { ...DEFAULT_DTW_OPTIMIZE_SETTINGS, intervalLength: 0 })
    expect(intervals).toHaveLength(1)
    expect(intervals[0]).toEqual({ coreFrom: 1000, coreTo: 1399, padFrom: 1000, padTo: 1399 })
  })
})

describe('optimizeDtw', () => {
  it('finds tie points following the per-interval shift', async () => {
    const result = await optimizeDtw({
      refDepths, refValues, tgtDepths, tgtValues,
      optimize: fastSettings,
      baseline: badBaseline,
    })

    expect(result.anchors.length).toBeGreaterThanOrEqual(3)
    const nearTransition = (depth: number) => [1130, 1260].some((boundary) => Math.abs(depth - boundary) <= 14)
    for (const anchor of result.anchors) {
      // The tie must map onto this interval's datum shift, not onto the
      // correlating neighbour event that the naive absolute-shift penalty
      // prefers. Anchors straddling the synthetic shift discontinuity are
      // exempt: the piecewise test data has no physically meaningful answer
      // there.
      if (!nearTransition(anchor.refDepth)) {
        expect(Math.abs(anchor.tgtDepth - (anchor.refDepth + shiftAt(anchor.refDepth)))).toBeLessThanOrEqual(3)
      }
      expect(anchor.tgtDepth).toBeGreaterThan(anchor.refDepth)
    }
    // Per-interval winners are reported with their core ranges.
    expect(result.intervals).toHaveLength(3)
    for (const interval of result.intervals) {
      expect(interval.score).toBeGreaterThan(0.4)
      expect(interval.settings.refProminence).toBeGreaterThan(0)
    }
    expect(result.optimizedScore).toBeGreaterThan(0.5)
  })

  it('scores the manual AUTO-DTW settings on the same partition for comparison', async () => {
    const bad = await optimizeDtw({
      refDepths, refValues, tgtDepths, tgtValues,
      optimize: fastSettings,
      baseline: badBaseline,
    })
    expect(bad.baselineScore).toBeLessThan(bad.optimizedScore)

    const manual = await optimizeDtw({
      refDepths, refValues, tgtDepths, tgtValues,
      optimize: fastSettings,
      baseline: DEFAULT_DTW_SETTINGS,
    })
    expect(Number.isFinite(manual.baselineScore)).toBe(true)
  })

  it('fails with a plain-English error when nothing aligns', async () => {
    const flat = { depths: [1000, 1001, 1002, 1003], values: [5, 5, 5, 5] }
    await expect(optimizeDtw({
      refDepths: flat.depths,
      refValues: flat.values,
      tgtDepths: flat.depths,
      tgtValues: flat.values,
      optimize: fastSettings,
    })).rejects.toThrow(/no usable tie points/)
  })
})

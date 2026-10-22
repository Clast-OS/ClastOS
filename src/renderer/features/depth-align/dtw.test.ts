/**
 * Direct coverage of the AUTO-DTW runner in dtw.js for the two behaviors the
 * tuning UI implies but the port initially missed: the `minShift` setting must
 * reach the match filter, and the spacing settings must act in depth units
 * (converted to sample counts with each curve's own sampling step), not in
 * raw sample counts.
 */
import { describe, expect, it } from 'vitest'
import { runAutoDTW } from './dtw.js'

/** Uniform depth grid at the given step. */
function depths(step: number, count: number, from = 1000): number[] {
  return Array.from({ length: count }, (_, i) => from + i * step)
}

/** Baseline 0 with one z-dominant Gaussian bump of the given width. */
function bumpTrain(grid: number[], bumps: Array<{ at: number; width: number }>): number[] {
  return grid.map((d) => {
    let v = 0
    for (const { at, width } of bumps) {
      v += Math.exp(-((d - at) ** 2) / (2 * width * width))
    }
    return v
  })
}

/** Shift every sample value by a constant depth offset using linear interpolation. */
function shiftValues(depths: number[], values: number[], shift: number): number[] {
  const srcStart = depths[0] + shift
  const step = depths[1] - depths[0]
  return depths.map((d) => {
    const pos = (d - srcStart) / step
    const i0 = Math.floor(pos)
    const f = pos - i0
    if (i0 < 0 || i0 + 1 >= values.length) return -999.25
    return values[i0] * (1 - f) + values[i0 + 1] * f
  })
}

describe('runAutoDTW — minimum match shift', () => {
  it('prunes already-aligned matches below minShift and keeps them when minShift is 0', () => {
    const step = 1
    const grid = depths(step, 400)
    // Two well-separated strong bumps; the target copies the first bump at
    // zero shift and pushes the second by 30 depth units.
    const refValues = bumpTrain(grid, [
      { at: 1100, width: 4 },
      { at: 1200, width: 4 },
    ])
    const shifted = shiftValues(grid, refValues, 30)
    const tgtValues = refValues.map((v, i) => (i * step < 150 ? v : shifted[i]))

    const withPruning = runAutoDTW(
      { depth: grid, value: refValues },
      { depth: grid, value: tgtValues },
      { refProminence: 0.2, tgtProminence: 0.2, refSpacing: 5, tgtSpacing: 5, maxShift: 100, minShift: 1 },
    )
    const withoutPruning = runAutoDTW(
      { depth: grid, value: refValues },
      { depth: grid, value: tgtValues },
      { refProminence: 0.2, tgtProminence: 0.2, refSpacing: 5, tgtSpacing: 5, maxShift: 100, minShift: 0 },
    )

    expect(withPruning.length).toBeGreaterThan(0)
    // With minShift 0 the aligned bump is kept as a tie at identical depth.
    expect(withoutPruning.some((t: { refDepth: number; tgtDepth: number }) => t.refDepth === t.tgtDepth)).toBe(true)

    // With the default minShift 1 every kept tie carries a real correction.
    for (const t of withPruning as Array<{ refDepth: number; tgtDepth: number }>) {
      expect(Math.abs(t.tgtDepth - t.refDepth)).toBeGreaterThanOrEqual(1)
    }
    // and the zero-shift tie is gone.
    expect(withPruning.some((t: { refDepth: number; tgtDepth: number }) => t.refDepth === t.tgtDepth)).toBe(false)
  })
})

describe('runAutoDTW — spacing in depth units', () => {
  // Feature spacing suppression lives in filterMatches' proximity merge
  // (TOLERANCE = spacing × depthStep), so it only discriminates depth-unit
  // semantics on a curve whose sampling step is below 1. A peak and a trough
  // near 1200/1203 refine (after smoothing) to features ~6 depth units apart
  // on this 0.5-unit grid; a spacing of 5 gives a 2.5-unit tolerance (< 6,
  // two ties) where raw sample semantics would give 5 (>= 6, merged into one).
  function pairAtStepHalf() {
    const step = 0.5
    const grid = depths(step, 800)
    const peakAt = (d: number) => Math.exp(-((d) ** 2) / (2 * 1.5 * 1.5))
    const refValues = grid.map((d) => peakAt(d - 1200) - peakAt(d - 1203))
    // Target: peak shifted +20, trough shifted +22 — near-equal shifts keep
    // the pair under the maxStretch filter so the spacing merge is the only
    // mechanism being tested.
    const tgtValues = grid.map((d) => peakAt(d - 1220) - peakAt(d - 1225))
    return { grid, refValues, tgtValues }
  }

  it('tolerance scales with the curve sampling step, not raw sample counts', () => {
    const { grid, refValues, tgtValues } = pairAtStepHalf()
    const run = (spacing: number) =>
      runAutoDTW(
        { depth: grid, value: refValues },
        { depth: grid, value: tgtValues },
        { refProminence: 0.2, tgtProminence: 0.2, refSpacing: spacing, tgtSpacing: spacing, maxShift: 100, minShift: 1 },
      )

    // 2.5-unit tolerance keeps both features; both ties are on-shift.
    const narrow = run(5)
    expect(narrow.length).toBe(2)
    for (const t of narrow) expect(Math.abs(t.tgtDepth - t.refDepth)).toBeGreaterThanOrEqual(20)

    // A 14-unit spacing (tolerance 7) merges the two near-features — under
    // raw sample semantics this would have been impossible at unit sampling.
    expect(run(14).length).toBe(1)
  })
})

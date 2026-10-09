import { describe, expect, it } from 'vitest'
import { findNearestDepth } from './findNearestDepth'

describe('findNearestDepth', () => {
  it('returns the exact match', () => {
    expect(findNearestDepth([1000, 1000.5, 1001], 1000.5)).toBe(1)
  })

  it('keeps legacy nearest-anywhere behavior without maxDistance', () => {
    // Mid-gap cursor still snaps (callers opt into the guard explicitly).
    expect(findNearestDepth([1000, 1001, 2000, 2001], 1500)).toBe(1)
  })

  it('returns -1 inside a data gap when guarded', () => {
    const depths = [1000, 1000.5, 1001, 2000, 2000.5]
    expect(findNearestDepth(depths, 1500, 0.75)).toBe(-1)
  })

  it('snaps within the radius on either side of a segment', () => {
    const depths = [1000, 1000.5, 1001, 2000, 2000.5]
    expect(findNearestDepth(depths, 1000.6, 0.75)).toBe(1)
    expect(findNearestDepth(depths, 1999.9, 0.75)).toBe(3)
  })

  it('returns -1 past the curve ends when guarded', () => {
    expect(findNearestDepth([1000, 1001], 999, 0.5)).toBe(-1)
    expect(findNearestDepth([1000, 1001], 1002, 0.5)).toBe(-1)
    expect(findNearestDepth([1000, 1001], 1001.4, 0.5)).toBe(1)
  })

  it('returns -1 for empty input', () => {
    expect(findNearestDepth([], 1000, 1)).toBe(-1)
  })
})

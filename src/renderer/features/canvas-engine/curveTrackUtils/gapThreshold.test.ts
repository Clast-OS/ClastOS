import { describe, expect, it } from 'vitest'
import { gapThreshold } from './gapThreshold'

describe('gapThreshold', () => {
  it('returns 3x the median step for regular sampling', () => {
    const depths = [1000, 1000.5, 1001, 1001.5, 1002]
    expect(gapThreshold(depths)).toBeCloseTo(1.5)
  })

  it('tolerates moderate jitter in the median step', () => {
    const depths = [1000, 1000.5, 1001.02, 1001.5, 1002.01]
    expect(gapThreshold(depths)).toBeGreaterThan(1.4)
    expect(gapThreshold(depths)).toBeLessThan(2)
  })

  it('stays below a real logging gap', () => {
    // 0.5 ft sampling with a 100 ft hole: the gap must exceed the threshold
    // but ordinary steps must not.
    const depths = [1000, 1000.5, 1001, 1101, 1101.5, 1102]
    const threshold = gapThreshold(depths)
    expect(1001 - 1000.5).toBeLessThan(threshold)
    expect(1101 - 1001).toBeGreaterThan(threshold)
  })

  it('handles decimated curves where kept samples span multiple steps', () => {
    // 4x decimation of 0.1 ft data: kept-step ~0.4, threshold ~3x median.
    const depths = Array.from({ length: 50 }, (_, i) => 1000 + i * 0.4)
    const threshold = gapThreshold(depths)
    expect(0.4).toBeLessThanOrEqual(threshold)
    expect(2.0).toBeGreaterThan(threshold)
  })

  it('returns Infinity for single-point or empty input', () => {
    expect(gapThreshold([])).toBe(Number.POSITIVE_INFINITY)
    expect(gapThreshold([1000])).toBe(Number.POSITIVE_INFINITY)
  })

  it('ignores non-increasing depths', () => {
    // Only positive steps count: [0.5, 0.6] -> median 0.6 -> threshold 1.8.
    const depths = [1000, 1000.5, 1000.5, 1000.4, 1001]
    expect(gapThreshold(depths)).toBeCloseTo(1.8)
  })
})

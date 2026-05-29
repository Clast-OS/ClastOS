import { describe, expect, it } from 'vitest'
import { computeEndpointStats } from './vshaleStats'

describe('computeEndpointStats', () => {
  it('preserves resolver precision instead of rounding min and max early', () => {
    const stats = computeEndpointStats([1.99, 2.01, 2.33, 2.67])
    expect(stats?.min_value).toBe(1.99)
    expect(stats?.max_value).toBe(2.67)
    expect(stats?.mean).toBeCloseTo(2.25, 10)
  })
})

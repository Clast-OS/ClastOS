import { describe, expect, it } from 'vitest'
import { nextZonationName } from './nextZonationName'

describe('nextZonationName', () => {
  it('increments zonation names for a well', () => {
    expect(nextZonationName([])).toBe('zonation_1')
    expect(nextZonationName([{ name: 'Zonation' }])).toBe('zonation_2')
    expect(nextZonationName([{ name: 'zonation_2' }, { name: 'zonation_7' }])).toBe('zonation_8')
  })
})

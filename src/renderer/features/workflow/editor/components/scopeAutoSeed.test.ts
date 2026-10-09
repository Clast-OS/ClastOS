// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { getIntentVocabulary } from '../../../inventory-intent/api'
import {
  MAX_AUTO_SEEDED_MEASUREMENTS,
  fetchArchiveMeasurementRequirements,
} from './scopeAutoSeed'

vi.mock('../../../inventory-intent/api', () => ({
  getIntentVocabulary: vi.fn(),
}))

const vocabularyMock = getIntentVocabulary as unknown as {
  mockResolvedValue: (value: unknown) => void
  mockRejectedValue: (reason: unknown) => void
}

function measurement(code: string, wells: number | null) {
  return { code, label: code, wells }
}

describe('fetchArchiveMeasurementRequirements', () => {
  it('seeds widest-held archive measurements as manual requirements', async () => {
    vocabularyMock.mockResolvedValue({
      archive_measurements: [
        measurement('caliper', 1),
        measurement('gamma_ray', 4),
        measurement('bulk_density', 3),
      ],
      curated_measurements: [],
    })
    const result = await fetchArchiveMeasurementRequirements()
    expect(result).toEqual([
      { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
      { axis: 'measurement', value: 'bulk_density', source: 'manual_override' },
      { axis: 'mnemonic', value: 'caliper', source: 'manual_override' },
    ])
  })

  it('maps underscore-free codes to the mnemonic axis and skips blanks', async () => {
    vocabularyMock.mockResolvedValue({
      archive_measurements: [
        measurement('RHOB', 2),
        measurement('  ', 5),
        measurement('DT', 3),
      ],
      curated_measurements: [],
    })
    const result = await fetchArchiveMeasurementRequirements()
    expect(result).toEqual([
      { axis: 'mnemonic', value: 'DT', source: 'manual_override' },
      { axis: 'mnemonic', value: 'RHOB', source: 'manual_override' },
    ])
  })

  it('caps the seed list so one connect cannot fan out unbounded oracle fetches', async () => {
    vocabularyMock.mockResolvedValue({
      archive_measurements: Array.from(
        { length: MAX_AUTO_SEEDED_MEASUREMENTS + 10 },
        (_, index) => measurement(`meas_${index}`, MAX_AUTO_SEEDED_MEASUREMENTS + 10 - index),
      ),
      curated_measurements: [],
    })
    const result = await fetchArchiveMeasurementRequirements()
    expect(result).toHaveLength(MAX_AUTO_SEEDED_MEASUREMENTS)
    expect(result[0]).toMatchObject({ value: 'meas_0' })
  })

  it('propagates vocabulary failures so the caller falls back to manual entry', async () => {
    vocabularyMock.mockRejectedValue(new Error('no backend'))
    await expect(fetchArchiveMeasurementRequirements()).rejects.toThrow('no backend')
  })
})

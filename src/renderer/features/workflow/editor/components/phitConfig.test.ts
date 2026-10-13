import { describe, expect, it } from 'vitest'
import { applyOverrideToRows, clearOverridesForRows, getPhitConfig, mergeRowOverride, rowConfig, rowOverrideFromConfig, type PhitConfig } from './phitConfig'

const config: PhitConfig = { rhoMf: 1.0, densityFeature: 'bulk_density', neutronFeature: 'neutron_porosity', curveName: 'PHIT_DN', matrixCurveName: 'RHOMA_DN', depthTolerance: 0.01, writeEnabled: true, row_overrides: { row_1: { rhoMf: 1.2 } } }

describe('phitConfig helpers', () => {
  it('defaults missing fields to the filtrate 1.0 baseline', () => {
    expect(getPhitConfig({})).toEqual({ rhoMf: 1.0, densityFeature: 'bulk_density', neutronFeature: 'neutron_porosity', curveName: 'PHIT_DN', matrixCurveName: 'RHOMA_DN', depthTolerance: 0.01, writeEnabled: true, row_overrides: {} })
  })
  it('builds bulk overrides from the current global config', () => {
    expect(rowOverrideFromConfig(config)).toEqual({ rhoMf: 1.0 })
  })
  it('applies and clears overrides across row sets', () => {
    expect(applyOverrideToRows(config, ['row_2', 'row_3'], { rhoMf: 1.1 })).toEqual({ row_1: { rhoMf: 1.2 }, row_2: { rhoMf: 1.1 }, row_3: { rhoMf: 1.1 } })
    expect(clearOverridesForRows(config, ['row_1'])).toEqual({})
  })
  it('drops cleared keys instead of storing undefined', () => {
    expect(mergeRowOverride(config, 'row_1', { rhoMf: undefined })).toEqual({})
  })
  it('resolves the effective row config with fallback to global', () => {
    expect(rowConfig(config, 'row_1').rhoMf).toBe(1.2)
    expect(rowConfig(config, 'row_9').rhoMf).toBe(1.0)
  })
})

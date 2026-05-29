import { describe, expect, it } from 'vitest'
import { applyOverrideToRows, clearOverridesForRows, rowOverrideFromConfig, type VshaleConfig } from './vshaleConfig'

const config: VshaleConfig = { method: 'linear', gr_min_source: 'default_10', gr_max_source: 'default_150', gr_min_manual: null, gr_max_manual: null, zone_clipping: 'endpoints_only', endpoint_overrides: { row_1: { method: 'clavier' } } }

describe('vshaleConfig helpers', () => {
  it('builds bulk overrides from the current global config', () => {
    expect(rowOverrideFromConfig(config)).toEqual({ method: 'linear', gr_min_source: 'default_10', gr_max_source: 'default_150', gr_min_manual: undefined, gr_max_manual: undefined })
  })
  it('applies and clears overrides across row sets', () => {
    expect(applyOverrideToRows(config, ['row_2', 'row_3'], { method: 'steiber' })).toEqual({ row_1: { method: 'clavier' }, row_2: { method: 'steiber' }, row_3: { method: 'steiber' } })
    expect(clearOverridesForRows(config, ['row_1'])).toEqual({})
  })
})

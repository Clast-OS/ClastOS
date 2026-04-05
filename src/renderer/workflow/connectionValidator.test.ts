import { describe, expect, it } from 'vitest'
import { validateConnection } from './connectionValidator'

describe('validateConnection', () => {
  it('accepts well canvas to crossplot on the well port', () => {
    expect(validateConnection('well_canvas', 'well', 'crossplot', 'well')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('accepts curve_float to curve_float', () => {
    expect(validateConnection('vshale_linear', 'vsh_curve', 'vshale_linear', 'gr_curve')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('rejects well to curve_float', () => {
    expect(validateConnection('well_source', 'well', 'vshale_linear', 'gr_curve')).toEqual({
      valid: false,
      reason: 'Cannot connect well to curve_float',
    })
  })
})

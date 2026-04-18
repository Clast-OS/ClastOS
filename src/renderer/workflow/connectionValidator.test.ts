import { describe, expect, it } from 'vitest'
import { validateConnection } from './connectionValidator'

describe('validateConnection', () => {
  it('accepts scope output on the vshale scope port', () => {
    expect(validateConnection('scope', 'scope', 'vshale', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('accepts scope list output on the vshale scope port', () => {
    expect(validateConnection('scope', 'wells', 'vshale', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('rejects run summary to scope', () => {
    expect(validateConnection('vshale', 'summary', 'vshale', 'scope')).toEqual({
      valid: false,
      reason: 'Cannot connect run_summary to scope',
    })
  })
})

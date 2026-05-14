import { describe, expect, it } from 'vitest'
import { getUserNodeScopeConfig } from './userNodeScopeConfig'
import type { UserNodeParam } from '../../features/user-nodes/types'

describe('userNodeScopeConfig', () => {
  it('defaults endpoint params to curve min/max sources and non-endpoint params to simple options', () => {
    const params: UserNodeParam[] = [
      { id: 'nphi_matrix', label: 'NPHI Matrix', type: 'number', default: null, options: [], endpoint: 'min' },
      { id: 'rhob_shale', label: 'RHOB Shale', type: 'number', default: null, options: [], endpoint: 'max' },
      { id: 'nphi_fluid', label: 'NPHI Fluid', type: 'number', default: 1, options: [] },
    ]
    const config = getUserNodeScopeConfig(params, null, {})
    expect(config.fields[0]?.source).toBe('min_value')
    expect(config.fields[1]?.source).toBe('max_value')
    expect(config.fields[2]?.options.map((item) => item[0])).toEqual(['default', 'manual'])
  })

  it('treats curve-linked params as endpoint-style when min/max is inferred from the name', () => {
    const params: UserNodeParam[] = [
      { id: 'nphi_matrix', label: 'NPHI Matrix', type: 'number', default: 0, options: [], scope: 'input:nphi' },
      { id: 'rhob_shale', label: 'RHOB Shale', type: 'number', default: 2.7, options: [], scope: 'input:rhob' },
    ]
    const config = getUserNodeScopeConfig(params, null, {})
    expect(config.fields[0]?.source).toBe('min_value')
    expect(config.fields[1]?.source).toBe('max_value')
    expect(config.fields[0]?.options.map((item) => item[0])).toContain('p5')
    expect(config.fields[1]?.options.map((item) => item[0])).toContain('max_value')
  })
})

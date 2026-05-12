import { describe, expect, it } from 'vitest'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { getUserNodeEndpointDescriptor } from './userNodeEndpointConfig'

describe('getUserNodeEndpointDescriptor', () => {
  it('ignores endpoint-like names without explicit metadata', () => {
    const node = {
      ...userNodeFixture,
      params: [
        { id: 'sp_clean_zone', label: 'SP clean zone', type: 'number' as const, default: -50, options: [] },
        { id: 'sp_shale_zone', label: 'SP shale zone', type: 'number' as const, default: 0, options: [] },
      ],
    }

    expect(getUserNodeEndpointDescriptor(node)).toBe(null)
  })

  it('uses explicit min and max parameter metadata', () => {
    const node = {
      ...userNodeFixture,
      params: [
        { id: 'alpha', label: 'Alpha', type: 'number' as const, default: 1, options: [], endpoint: 'min' as const },
        { id: 'omega', label: 'Omega', type: 'number' as const, default: 9, options: [], endpoint: 'max' as const },
      ],
    }
    const descriptor = getUserNodeEndpointDescriptor(node)

    expect(descriptor?.min.id).toBe('alpha')
    expect(descriptor?.max.id).toBe('omega')
    expect(descriptor?.hiddenIds.has('alpha_source')).toBe(true)
  })
})

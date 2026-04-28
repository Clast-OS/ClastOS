import { describe, expect, it } from 'vitest'
import { getDefaultNodeConfig, getNodeByType } from '.'
import { userNodeType } from './userNode'

describe('user workflow node registration', () => {
  it('creates a stable registration from a user-node id', () => {
    const type = userNodeType('vshale_user')
    const node = getNodeByType(type)
    expect(node?.type).toBe('user_node:vshale_user')
    expect(node?.inputs[0].type).toBe('scope')
    expect(node?.outputs[0].type).toBe('run_summary')
    expect(getDefaultNodeConfig(type).userNodeId).toBe('vshale_user')
  })
})

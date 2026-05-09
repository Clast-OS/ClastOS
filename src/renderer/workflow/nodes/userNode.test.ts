import { describe, expect, it } from 'vitest'
import { clearUserNodeCache, rememberUserNode } from '../../features/user-nodes/userNodeRegistryCache'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { getDefaultNodeConfig, getNodeByType } from '.'
import { userNodeType } from './userNode'

describe('user workflow node registration', () => {
  it('creates a stable registration from a user-node id', () => {
    clearUserNodeCache()
    rememberUserNode({ ...userNodeFixture, id: 'vshale_user', name: 'VShale from SP' })
    const type = userNodeType('vshale_user')
    const node = getNodeByType(type)
    expect(node?.type).toBe('user_node:vshale_user')
    expect(node?.displayName).toBe('VShale from SP')
    expect(node?.inputs[0].type).toBe('scope')
    expect(node?.outputs.length).toBe(1)
    expect(node?.outputs[0].type).toBe('run_summary')
    expect(node?.customization.config).toBe(true)
    expect(getDefaultNodeConfig(type).userNodeId).toBe('vshale_user')
    expect(getDefaultNodeConfig(type).nodeLabel).toBe('VShale from SP')
  })
})

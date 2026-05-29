// @vitest-environment jsdom
import './userNodeWorkflowPropertiesTestSupport'
import { afterEach, describe, expect, it } from 'vitest'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { createNode, resetUserNodeWorkflowState } from './userNodeWorkflowPropertiesWorkflow'
import { renderUserNodeProperties } from './userNodeWorkflowPropertiesRender'
import { resetUserNodeWorkflowPropertiesTestState, seedUserNode } from './userNodeWorkflowPropertiesTestSupport'

describe('UserNodeWorkflowProperties', () => {
  afterEach(() => {
    resetUserNodeWorkflowState()
    resetUserNodeWorkflowPropertiesTestState()
  })

  it('does not crash on legacy cached records without methods', async () => {
    const legacy = { ...userNodeFixture, id: 'legacy', methods: undefined } as unknown as UserNodeRecord
    seedUserNode(legacy)
    const { workflowId, nodeId } = createNode('user_node:legacy')
    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:legacy' })
    expect(host.textContent).toContain('Models')
    expect(host.textContent).toContain('Config')
    expect(host.textContent?.includes('Shared parameters')).toBe(false)
    unmount()
  })

  it('uses the standard table for generic user-node parameters', async () => {
    seedUserNode(userNodeFixture)
    const { workflowId, nodeId } = createNode('user_node:vsh')
    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:vsh' })
    expect(host.textContent).toContain('GR Min')
    expect(host.textContent).toContain('10')
    expect(host.textContent).toContain('Default')
    expect(Boolean(host.querySelector('input[type="number"]'))).toBe(false)
    unmount()
  })
})

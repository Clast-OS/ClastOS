// @vitest-environment jsdom
import './userNodeWorkflowPropertiesTestSupport'
import { afterEach, describe, expect, it } from 'vitest'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { useWorkflowStore } from '../../stores/workflowStore'
import { createNode, resetUserNodeWorkflowState } from './userNodeWorkflowPropertiesWorkflow'
import { renderUserNodeProperties } from './userNodeWorkflowPropertiesRender'
import { resetUserNodeWorkflowPropertiesTestState, seedUserNode } from './userNodeWorkflowPropertiesTestSupport'

describe('UserNodeWorkflowProperties contract refresh', () => {
  afterEach(() => {
    resetUserNodeWorkflowState()
    resetUserNodeWorkflowPropertiesTestState()
  })

  it('refreshes stale cached contracts and removes undeclared params from config', async () => {
    seedUserNode({ ...userNodeFixture, id: 'vsh', params: [{ id: 'nphi_matrix', label: 'NPHI Matrix', type: 'number', default: 0, options: [] }, { id: 'rhob_matrix', label: 'RHOB Matrix', type: 'number', default: 2.65, options: [] }] }, userNodeFixture)
    const { workflowId, nodeId } = createNode('user_node:vsh', { params: { gr_min: 10, nphi_matrix: 0, rhob_matrix: 2.65 } })
    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:vsh', flushCount: 2 })
    expect(host.textContent?.includes('NPHI Matrix')).toBe(false)
    expect(host.textContent).toContain('GR Min')
    expect(useWorkflowStore.getState().getNode(workflowId, nodeId)?.config.params).toEqual({ gr_min: 10 })
    unmount()
  })
})

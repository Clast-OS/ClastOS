// @vitest-environment jsdom
import './userNodeWorkflowPropertiesTestSupport'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userNodeFixture } from '../../features/user-nodes/userNodeTestFixture'
import { createNode, resetUserNodeWorkflowState } from './userNodeWorkflowPropertiesWorkflow'
import { renderUserNodeProperties } from './userNodeWorkflowPropertiesRender'
import { resetUserNodeWorkflowPropertiesTestState, runCalls, seedUserNode } from './userNodeWorkflowPropertiesTestSupport'

describe('UserNodeWorkflowProperties autorun', () => {
  afterEach(() => {
    resetUserNodeWorkflowState()
    resetUserNodeWorkflowPropertiesTestState()
  })

  it('runs select changes immediately when autorun is enabled', async () => {
    vi.useFakeTimers()
    seedUserNode({ ...userNodeFixture, id: 'select_vsh', params: [{ id: 'model', label: 'Model', type: 'select', default: 'linear', options: ['linear', 'larionov'] }] })
    const { workflowId, nodeId } = createNode('user_node:select_vsh')
    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:select_vsh', config: { autoRun: true } })
    const select = host.querySelector('select') as HTMLSelectElement | null
    await act(async () => {
      if (!select) return
      Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set?.call(select, 'larionov')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      vi.advanceTimersByTime(1)
      await Promise.resolve()
    })
    expect(JSON.stringify(runCalls)).toContain(JSON.stringify([workflowId, nodeId]))
    unmount()
  })
})

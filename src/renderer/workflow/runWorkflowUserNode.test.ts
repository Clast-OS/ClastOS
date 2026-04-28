// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { useProjectStore } from '../shared/stores/projectStore'
import { useWorkflowStore } from '../stores/workflowStore'
import { runWorkflow } from './runWorkflow'

describe('runWorkflow user nodes', () => {
  it('includes user-node workflow cards in the backend run spec', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => undefined })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const userId = state.addNode(workflowId, 'user_node:vshale_user', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: userId, targetPortId: 'scope' })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: userId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(body).toContain('"type":"user_node:vshale_user"')
      expect(body).toContain('"userNodeId":"vshale_user"')
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

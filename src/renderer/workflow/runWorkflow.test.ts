// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { runWorkflow } from './runWorkflow'
import { useProjectStore } from '../shared/stores/projectStore'
import { useWorkflowStore } from '../stores/workflowStore'

describe('runWorkflow', () => {
  it('skips unsupported legacy nodes like review when building the run spec', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    useWorkflowStore.setState({
      workflows: (useWorkflowStore.getState().workflows ?? []).map((entry) => entry.id !== workflowId
        ? entry
        : {
            ...entry,
            nodes: [...entry.nodes, {
              id: 'legacy-review',
              type: 'review',
              position: { x: 2, y: 0 },
              widthPx: 360,
              config: {},
              executionMode: 'eager',
              status: 'idle',
              error: null,
              outputs: {},
              outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' },
              canvasState: 'none',
              canvasId: null,
              lastExecutedAt: null,
            }],
            edges: [...entry.edges, {
              id: 'edge-1',
              sourceNodeId: scopeId,
              sourcePortId: 'scope',
              targetNodeId: vshaleId,
              targetPortId: 'scope',
            }, {
              id: 'edge-2',
              sourceNodeId: vshaleId,
              sourcePortId: 'result',
              targetNodeId: 'legacy-review',
              targetPortId: 'result_curve',
            }],
          }),
    })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: vshaleId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(body).toContain('"type":"scope"')
      expect(body).toContain('"type":"vshale"')
      expect(body.includes('"type":"review"')).toBeFalsy()
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('normalizes legacy vshale defaults before sending the run spec', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' })
    const workflow = useWorkflowStore.getState().getWorkflow(workflowId)
    useWorkflowStore.setState({
      workflows: (useWorkflowStore.getState().workflows ?? []).map((entry) => entry.id !== workflowId || !workflow
        ? entry
        : {
            ...entry,
            nodes: entry.nodes.map((node) => node.id !== vshaleId
              ? node
              : {
                  ...node,
                  config: { method: 'linear' },
                  outputConfig: undefined as never,
                }),
          }),
    })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: vshaleId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(body).toContain('"curveName":"Vsh_GR"')
      expect(body).toContain('"writeEnabled":true')
      expect(body).toContain('"outputConfig":{"target":"parent","datasetName":"","suffix":"","onConflict":"overwrite"}')
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

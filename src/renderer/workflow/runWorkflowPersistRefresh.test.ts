// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { useCanvasStore } from '../stores/canvasStore'
import { useProjectStore } from '../shared/stores/projectStore'
import { useWorkflowStore } from '../stores/workflowStore'
import { runWorkflow } from './runWorkflow'

describe('runWorkflow persisted curve refresh', () => {
  it('remaps plotted curves when a workflow rerun overwrites them', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const refreshProjectBrowser = vi.fn(async () => undefined)
    const updateCurveProperties = vi.fn()
    useProjectStore.setState({ wells: [], refreshProjectBrowser })
    useCanvasStore.setState({ canvases: [{ canvasId: 'canvas', panels: [{ panelId: 'panel', tracks: [{ trackId: 'track', curves: [{ instanceId: 'i1', curveId: 'old', curveName: 'VSH_R', wellId: 'well-1' }] }] }] }], updateCurveProperties } as Partial<ReturnType<typeof useCanvasStore.getState>>)
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 56706 } }, configurable: true })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 }, { curveName: 'VSH_R', writeEnabled: true })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' })
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () => new Response(JSON.stringify({ nodes: [{ node_id: scopeId, status: 'done', outputs: {} }, { node_id: vshaleId, status: 'done', outputs: { result: { curve_id: 'new', curve_name: 'VSH_R', well_id: 'well-1', replaced_curve_id: 'old' } } }] }), { status: 200 })) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(updateCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i1', { curveId: 'new', curveName: 'VSH_R' })
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

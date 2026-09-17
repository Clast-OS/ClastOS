// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { CanvasDocument, CurveOnTrack } from '../../canvas-engine/models'
import { useCanvasStore } from '../../canvas/canvasStore'
import type { CanvasState } from '../../canvas/canvasStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useWorkflowStore } from '../store'
import { runWorkflow } from './runWorkflow'

const canvas = (curve: CurveOnTrack): CanvasDocument => ({
  canvasId: 'canvas',
  name: 'Canvas',
  panels: [{
    panelId: 'panel', name: 'Panel', depthTrack: { width: 80 },
    tracks: [{ trackId: 'track', width: 160, curves: [curve] }],
    viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true,
  }],
  masterViewport: { depthFrom: 1000, depthTo: 1100 },
  createdAt: '2026-05-08T00:00:00Z',
  updatedAt: '2026-05-08T00:00:00Z',
})

describe('runWorkflow persisted curve refresh', () => {
  it('remaps plotted curves when a workflow rerun overwrites them', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const refreshProjectBrowser = vi.fn(async () => undefined)
    const retargetCurveProperties = vi.fn()
    useProjectStore.setState({ wells: [], refreshProjectBrowser })
    useCanvasStore.setState({
      canvases: [canvas({
        instanceId: 'i1', curveId: 'old', curveName: 'VSH_R', wellId: 'well-1',
        wellName: 'Well 1', color: '#10B981', lineWidth: 2, opacity: 1,
        scaleMin: 0, scaleMax: 100, scaleType: 'linear', scaleReversed: false, visible: true,
      })],
      retargetCurveProperties,
    } satisfies Partial<CanvasState>)
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 56706 } }, configurable: true })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 }, { curveName: 'VSH_R', writeEnabled: true })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' })
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () => new Response(JSON.stringify({ nodes: [{ node_id: scopeId, status: 'done', outputs: {} }, { node_id: vshaleId, status: 'done', outputs: { result: { curve_id: 'new', curve_name: 'VSH_R', well_id: 'well-1', dataset_id: 'ds1', replaced_curve_id: 'old' } } }] }), { status: 200 })) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(retargetCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i1', { curveId: 'new', curveName: 'VSH_R' })
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

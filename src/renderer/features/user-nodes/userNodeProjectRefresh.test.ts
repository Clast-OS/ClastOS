import { describe, expect, it, vi } from 'vitest'
import type { CanvasDocument, CurveOnTrack } from '../../features/canvas-engine/models'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useCanvasStore } from '../../stores/canvasStore'
import type { CanvasState } from '../../stores/canvasStore'
import type { UserNodePersistedCurveOutput, UserNodeRunResult } from './types'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'

const result = (
  persisted: UserNodePersistedCurveOutput[],
  status: UserNodeRunResult['status'] = 'done',
): UserNodeRunResult => ({
  node_id: 'node',
  status,
  outputs: {},
  duration_ms: 1,
  validation_errors: [],
  persisted_outputs: persisted,
})

const curve = (
  instanceId: string,
  curveId: string,
): CurveOnTrack => ({
  instanceId, curveId, curveName: 'VSH', wellId: 'well', wellName: 'Well 1',
  color: '#10B981', lineWidth: 2, opacity: 1, scaleMin: 0, scaleMax: 100,
  scaleType: 'linear', scaleReversed: false, visible: true,
})

const canvas = (curves: CurveOnTrack[]): CanvasDocument => ({
  canvasId: 'canvas',
  name: 'Canvas',
  panels: [{
    panelId: 'panel', name: 'Panel', depthTrack: { width: 80 },
    tracks: [{ trackId: 'track', width: 160, curves }], viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true,
  }],
  masterViewport: { depthFrom: 1000, depthTo: 1100 },
  createdAt: '2026-05-08T00:00:00Z',
  updatedAt: '2026-05-08T00:00:00Z',
})

describe('refreshProjectBrowserAfterUserNodePersist', () => {
  it('refreshes when a user node persisted outputs', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'c1', curve_name: 'VSH', well_id: 'well', dataset_id: 'dataset-1' }]))
    expect(refreshProjectBrowser).toHaveBeenCalledWith({ invalidateCanvas: false })
  })

  it('retargets matching canvas curves before refresh', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    const retargetCurveProperties = vi.fn()
    useProjectStore.setState({ refreshProjectBrowser })
    useCanvasStore.setState({ canvases: [canvas([curve('i1', 'old')])], retargetCurveProperties } satisfies Partial<CanvasState>)
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'new', curve_name: 'VSH', well_id: 'well', dataset_id: 'dataset-1', replaced_curve_id: 'old' }]))
    expect(retargetCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i1', { curveId: 'new', curveName: 'VSH' })
  })

  it('retargets every retired duplicate curve id', () => {
    const retargetCurveProperties = vi.fn()
    useProjectStore.setState({ refreshProjectBrowser: vi.fn(async () => undefined) })
    useCanvasStore.setState({
      canvases: [canvas([curve('i1', 'old-a'), curve('i2', 'old-b')])],
      retargetCurveProperties,
    } satisfies Partial<CanvasState>)
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'new', curve_name: 'VSH', well_id: 'well', dataset_id: 'dataset-1', replaced_curve_ids: ['old-a', 'old-b'] }]))
    expect(retargetCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i1', { curveId: 'new', curveName: 'VSH' })
    expect(retargetCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i2', { curveId: 'new', curveName: 'VSH' })
  })

  it('ignores dry results without persisted outputs', () => {
    let calls = 0
    const refreshProjectBrowser = async () => { calls += 1 }
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserAfterUserNodePersist(result([]))
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'c1', curve_name: 'VSH', well_id: 'well', dataset_id: 'dataset-1' }], 'invalid_output'))
    expect(calls).toBe(0)
  })
})

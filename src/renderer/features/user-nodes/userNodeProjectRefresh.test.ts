import { describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useCanvasStore } from '../../stores/canvasStore'
import type { UserNodeRunResult } from './types'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'

const result = (
  persisted: Record<string, unknown>[],
  status: UserNodeRunResult['status'] = 'done',
): UserNodeRunResult => ({
  node_id: 'node',
  status,
  outputs: {},
  duration_ms: 1,
  validation_errors: [],
  persisted_outputs: persisted,
})

describe('refreshProjectBrowserAfterUserNodePersist', () => {
  it('refreshes when a user node persisted outputs', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'c1' }]))
    expect(refreshProjectBrowser).toHaveBeenCalledOnce()
  })

  it('retargets matching canvas curves before refresh', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    const updateCurveProperties = vi.fn()
    useProjectStore.setState({ refreshProjectBrowser })
    useCanvasStore.setState({
      canvases: [{ canvasId: 'canvas', panels: [{ panelId: 'panel', tracks: [{ trackId: 'track', curves: [{ instanceId: 'i1', curveId: 'old', curveName: 'VSH', wellId: 'well' }] }] }] }],
      updateCurveProperties,
    } as Partial<ReturnType<typeof useCanvasStore.getState>>)
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'new', curve_name: 'VSH', well_id: 'well', replaced_curve_id: 'old' }]))
    expect(updateCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i1', { curveId: 'new', curveName: 'VSH' })
  })

  it('retargets every retired duplicate curve id', () => {
    const updateCurveProperties = vi.fn()
    useProjectStore.setState({ refreshProjectBrowser: vi.fn(async () => undefined) })
    useCanvasStore.setState({
      canvases: [{ canvasId: 'canvas', panels: [{ panelId: 'panel', tracks: [{ trackId: 'track', curves: [
        { instanceId: 'i1', curveId: 'old-a', curveName: 'VSH', wellId: 'well' },
        { instanceId: 'i2', curveId: 'old-b', curveName: 'VSH', wellId: 'well' },
      ] }] }] }],
      updateCurveProperties,
    } as Partial<ReturnType<typeof useCanvasStore.getState>>)
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'new', curve_name: 'VSH', well_id: 'well', replaced_curve_ids: ['old-a', 'old-b'] }]))
    expect(updateCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i1', { curveId: 'new', curveName: 'VSH' })
    expect(updateCurveProperties).toHaveBeenCalledWith('canvas', 'panel', 'track', 'i2', { curveId: 'new', curveName: 'VSH' })
  })

  it('ignores dry results without persisted outputs', () => {
    let calls = 0
    const refreshProjectBrowser = async () => { calls += 1 }
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserAfterUserNodePersist(result([]))
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'c1' }], 'invalid_output'))
    expect(calls).toBe(0)
  })
})

// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCanvasData } from './useCanvasData'
import { loadCanvasData } from './loadCanvasData'
import { publishCanvasPreviewCurveData } from '../canvasPreviewCurveData'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('./loadCanvasData', () => {
  const resetCanvasDataCache = (curveDataMapRef: { current: Map<string, unknown> }, curveMetadataByWellRef: { current: Record<string, unknown> }, wellDepthRangeByWellRef: { current: Record<string, unknown> }, missingCurveIdsRef: { current: Set<string> }) => {
    curveDataMapRef.current = new Map()
    curveMetadataByWellRef.current = {}
    wellDepthRangeByWellRef.current = {}
    missingCurveIdsRef.current.clear()
  }
  return { resetCanvasDataCache, loadCanvasData: vi.fn(async ({ setCurveDataVersion }) => { setCurveDataVersion((v: number) => v + 1); return { pendingRetry: false } }) }
})

const activeCanvas = { canvasId: 'canvas-1', panels: [{ panelId: 'panel-1', tracks: [{ trackId: 'track-1', curves: [{ curveId: 'curve-1', wellId: 'well-1', instanceId: 'inst-1' }] }] }] }
const activeCanvasWithUserNodeOutput = {
  canvasId: 'canvas-1',
  panels: [{
    panelId: 'panel-1',
    tracks: [{
      trackId: 'track-1',
      meta: { userNodeWellCanvasOutputBinding: { bindingId: 'binding-1' } },
      curves: [{ curveId: 'curve-2', wellId: 'well-1', instanceId: 'inst-2' }],
    }],
  }],
}
let latest: ReturnType<typeof useCanvasData> | null = null
type MockedLoadCanvasData = typeof loadCanvasData & { mockClear: () => void; mock: { calls: unknown[][] } }
const mockedLoadCanvasData = loadCanvasData as MockedLoadCanvasData
const flush = async () => { await Promise.resolve(); await Promise.resolve() }

function Harness() {
  latest = useCanvasData({ activeCanvasId: 'canvas-1', activeCanvas: activeCanvas as never, currentProjectPath: '/tmp/project', removeCurveFromTrack: vi.fn() })
  return null
}

function UserNodeOutputHarness() {
  latest = useCanvasData({ activeCanvasId: 'canvas-1', activeCanvas: activeCanvasWithUserNodeOutput as never, currentProjectPath: '/tmp/project', removeCurveFromTrack: vi.fn() })
  return null
}

describe('useCanvasData', () => {
  afterEach(() => {
    latest = null
    document.body.innerHTML = ''
    mockedLoadCanvasData.mockClear()
  })

  it('reloads cached curves after a well refresh event', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => { root.render(<Harness />); await flush() })
    expect(mockedLoadCanvasData.mock.calls.length).toBe(1)
    latest?.curveDataMapRef.current.set('curve-1', {} as never)
    await act(async () => { window.dispatchEvent(new Event('clastos:well-loaded')); await flush() })
    expect(mockedLoadCanvasData.mock.calls.length).toBe(2)
    expect(latest?.curveDataMapRef.current.has('curve-1')).toBe(true)
    await act(async () => root.unmount())
  })

  it('aliases replaced curve ids before the refreshed payload arrives', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => { root.render(<Harness />); await flush() })
    const initialVersion = latest?.curveDataVersion ?? 0
    latest?.curveDataMapRef.current.set('curve-1', { curveId: 'curve-1', curveName: 'Old' } as never)
    await act(async () => {
      window.dispatchEvent(new CustomEvent('clastos:curve-remapped', { detail: { replacedCurves: [{ curve_id: 'curve-2', curve_name: 'New', replaced_curve_id: 'curve-1' }] } }))
      await flush()
    })
    expect(latest?.curveDataMapRef.current.get('curve-2')).toHaveProperty('curveName', 'New')
    expect(latest?.curveDataVersion === initialVersion).toBe(false)
    expect(mockedLoadCanvasData.mock.calls.length).toBe(2)
    expect(latest?.loading).toBe(false)
    await act(async () => root.unmount())
  })

  it('marks workflow user-node output curves as retryable while loading', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => { root.render(<UserNodeOutputHarness />); await flush() })
    const args = mockedLoadCanvasData.mock.calls[0]?.[0] as { curveRefs: Array<{ curveId: string; deferMissingRemoval?: boolean }> }
    expect(args.curveRefs).toEqual([{ curveId: 'curve-2', wellId: 'well-1', deferMissingRemoval: true }])
    await act(async () => root.unmount())
  })

  it('hydrates cached preview curve data for workflow output curves on mount', async () => {
    const preview = {
      curveId: 'curve-2',
      curveName: 'VSH_SP',
      unit: 'v/v',
      depth: [1000, 1001],
      value: [0.1, 0.2],
    }
    publishCanvasPreviewCurveData(preview)
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => { root.render(<UserNodeOutputHarness />); await flush() })
    expect(latest?.curveDataMapRef.current.get('curve-2')).toHaveProperty('curveName', 'VSH_SP')
    expect(latest?.curveDataMapRef.current.get('curve-2')?.value).toEqual([0.1, 0.2])
    const hydratedVersion = latest?.curveDataVersion
    await act(async () => { publishCanvasPreviewCurveData(preview); await flush() })
    expect(latest?.curveDataVersion).toBe(hydratedVersion)
    await act(async () => root.unmount())
  })
})

import { describe, expect, it } from 'vitest'
import type { CanvasState } from './canvasStore.types'
import { loadCanvasesFromDB } from './canvasPersistenceLoad'

const canvas = (zoneDatasetId: string | null) => ({
  canvasId: 'canvas-1',
  name: 'Well Canvas 1',
  panels: [{ panelId: 'panel-1', name: 'Panel 1', depthTrack: { width: 80 }, viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true, tracks: [{ trackId: 'track-1', trackType: 'zones', width: 96, label: 'Zonation', curves: [], zoneDatasetId }] }],
  masterViewport: { depthFrom: 1000, depthTo: 1100 },
  createdAt: '2026-04-24T00:00:00.000Z',
  updatedAt: '2026-04-24T00:00:00.000Z',
})

describe('canvasPersistenceLoad', () => {
  it('refreshes existing canvas data when backend canvas json changes', async () => {
    const originalWindow = globalThis.window
    const originalFetch = globalThis.fetch
    let state = { canvases: [canvas('stale-zone')], activeCanvasId: 'canvas-1', selectedTrackId: 'track-1', selectedCurveInstanceId: null, selectedCurveInstanceIds: [], inspectorItem: null, isPropertiesPanelOpen: true, openWellCanvasForWell: async () => undefined } as unknown as CanvasState
    const set = (partial: Partial<CanvasState> | ((s: CanvasState) => Partial<CanvasState>)) => { state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) } }
    const get = () => state
    Object.defineProperty(globalThis, 'window', { value: { electronAPI: { getBackendPort: async () => 57821 } }, configurable: true })
    globalThis.fetch = (async () => new Response(JSON.stringify([{ canvas_id: 'canvas-1', name: 'Well Canvas 1', canvas_json: canvas(null) }]), { status: 200 })) as typeof fetch
    try {
      await loadCanvasesFromDB(get, set)
      expect(state.canvases[0].panels[0].tracks[0].zoneDatasetId).toBe(null)
      expect(state.activeCanvasId).toBe('canvas-1')
      expect(state.selectedTrackId).toBe('track-1')
    } finally {
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
      globalThis.fetch = originalFetch
    }
  })
})

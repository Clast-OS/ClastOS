import { describe, expect, it, vi } from 'vitest'
import { syncZoneDatasetToCanvas } from './syncZoneDatasetToCanvas'
import { useCanvasStore } from '../../stores/canvasStore'
import { useProjectStore } from '../../shared/stores/projectStore'

describe('syncZoneDatasetToCanvas', () => {
  it('refreshes the browser and adds a zonation track to the rightmost side', async () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    const openWellCanvasForWell = vi.fn(async () => 'canvas-1')
    const addTrack = vi.fn(() => 'track-zones')
    const updateTrackProperties = vi.fn()
    const saveCanvasesToDB = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser, wells: [{ well_id: 'well-1', well_name: 'A-1', datasets: [] }] })
    useCanvasStore.setState({
      canvases: [{ canvasId: 'canvas-1', name: 'Canvas', panels: [{ panelId: 'panel-1', name: 'Panel', depthTrack: { width: 80 }, viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true, tracks: [{ trackId: 'curve-1', width: 180, curves: [] }] }], masterViewport: { depthFrom: 1000, depthTo: 1100 }, createdAt: '', updatedAt: '' }],
      setActiveWell: vi.fn(),
      setActiveCanvas: vi.fn(),
      openWellCanvasForWell,
      addTrack,
      updateTrackProperties,
      saveCanvasesToDB,
    })
    await syncZoneDatasetToCanvas({ dataset_id: 'zone-1', dataset_name: 'Zonation A', well_id: 'well-1', well_name: 'A-1', canvas_id: 'canvas-1', envelope_top_md: 1000, envelope_base_md: 1100 })
    expect(refreshProjectBrowser).toHaveBeenCalledWith({ invalidateCanvas: false })
    expect(addTrack).toHaveBeenCalledWith('canvas-1', 'panel-1', 1, 'zones')
    expect(updateTrackProperties.mock.calls[0]?.[0]).toBe('canvas-1')
    expect(updateTrackProperties.mock.calls[0]?.[1]).toBe('panel-1')
    expect(updateTrackProperties.mock.calls[0]?.[2]).toBe('track-zones')
    expect(updateTrackProperties.mock.calls[0]?.[3]).toHaveProperty('zoneDatasetId', 'zone-1')
    expect(updateTrackProperties.mock.calls[0]?.[3]).toHaveProperty('label', 'Zonation A')
    expect(saveCanvasesToDB).toHaveBeenCalledOnce()
  })
})

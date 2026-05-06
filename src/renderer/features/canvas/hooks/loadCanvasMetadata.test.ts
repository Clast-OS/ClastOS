import { describe, expect, it, vi } from 'vitest'
import { fetchBackendJson } from '../../../lib/backendClient'
import { loadCanvasMetadata } from './loadCanvasMetadata'

vi.mock('../../../lib/backendClient', () => ({ fetchBackendJson: vi.fn(), BackendRequestError: class extends Error { status = 500 } }))

describe('loadCanvasMetadata', () => {
  it('refetches curves when cached metadata misses a required curve id', async () => {
    ;(fetchBackendJson as any).mockReset()
    ;(fetchBackendJson as any).mockResolvedValueOnce([{ curve_id: 'new', curve_name: 'VSH', unit: 'v/v', dataset_name: 'Workflow Outputs', point_count: 2, depth_from: 1000, depth_to: 1001 }])
    const curveMetadataByWellRef = { current: { well: [{ curve_id: 'old', curve_name: 'VSH', unit: 'v/v', dataset_name: 'Workflow Outputs', point_count: 2, depth_from: 1000, depth_to: 1001 }] } }
    const wellDepthRangeByWellRef = { current: { well: { depthFrom: 1000, depthTo: 1001 } } }
    await loadCanvasMetadata(['well'], { well: ['new'] }, curveMetadataByWellRef as never, wellDepthRangeByWellRef as never, new AbortController().signal)
    expect((fetchBackendJson as any).mock.calls[0][0]).toBe('/curves?well_id=well')
    expect(curveMetadataByWellRef.current.well[0].curve_id).toBe('new')
  })

  it('reuses cached metadata when required ids are already present', async () => {
    ;(fetchBackendJson as any).mockReset()
    const curveMetadataByWellRef = { current: { well: [{ curve_id: 'curve-1', curve_name: 'GR', unit: 'gAPI', dataset_name: 'Raw LAS', point_count: 2, depth_from: 1000, depth_to: 1001 }] } }
    const wellDepthRangeByWellRef = { current: { well: { depthFrom: 1000, depthTo: 1001 } } }
    await loadCanvasMetadata(['well'], { well: ['curve-1'] }, curveMetadataByWellRef as never, wellDepthRangeByWellRef as never, new AbortController().signal)
    expect((fetchBackendJson as any).mock.calls.length).toBe(0)
  })
})

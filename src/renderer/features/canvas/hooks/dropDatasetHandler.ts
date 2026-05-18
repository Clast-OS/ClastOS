import type { CanvasEngine } from '../../canvas-engine/CanvasEngine'
import type { CurveOnTrack, TrackType } from '../../canvas-engine/models'
import type { DatasetDragPayload } from '../../../shared/types/drag'
import { fetchZoneDataset } from '../../wellCanvas/zonesApi'
import { useCanvasStore } from '../../../stores/canvasStore'

interface DropParams {
  payload: DatasetDragPayload
  dropX: number
  engineRef: React.RefObject<CanvasEngine | null>
  activeCanvas: { canvasId: string; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; trackType?: string; curves: CurveOnTrack[] }> }> } | null
  nextCanvasName: string
  createCanvas: (name: string) => string
  setActiveCanvas: (canvasId: string) => void
  setActiveWell: (wellId: string, wellName: string) => void
  addTrack: (canvasId: string, panelId: string, insertIndex?: number, type?: TrackType) => string | null
  updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Record<string, unknown>) => void
  updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void
  onCanvasCreated?: (canvasId: string) => void
}

export async function handleDropDataset(params: DropParams) {
  const { payload, dropX, engineRef, activeCanvas, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, updateTrackProperties, updatePanelViewport, onCanvasCreated } = params
  if (payload.datasetType !== 'zonation') throw new Error(`${payload.datasetName} cannot be dropped into Well Canvas yet`)
  setActiveWell(payload.wellId, payload.wellName)
  const dataset = await fetchZoneDataset(payload.datasetId)

  let canvas = activeCanvas
  if (!canvas) {
    const newCanvasId = createCanvas(nextCanvasName)
    setActiveCanvas(newCanvasId)
    canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === newCanvasId) ?? null
    if (!canvas) throw new Error('Failed to create a Well Canvas for the zonation dataset')
    onCanvasCreated?.(newCanvasId)
  }

  const primaryPanel = canvas.panels[0]
  if (!primaryPanel) throw new Error('Well Canvas is missing its primary panel')
  const shouldInitializeViewport = canvas.panels.every((panel) =>
    panel.tracks.every((track) => track.curves.length === 0),
  )
  const dropTarget = engineRef.current?.getDropTargetAtX(dropX) ?? null
  const targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId
  let insertIndex: number | undefined
  if (dropTarget?.type === 'track') {
    const panel = canvas.panels.find((item) => item.panelId === dropTarget.panelId)
    const trackIndex = panel?.tracks.findIndex((item) => item.trackId === dropTarget.trackId) ?? -1
    if (trackIndex >= 0) insertIndex = trackIndex + 1
  }
  if (dropTarget?.type === 'insert') insertIndex = dropTarget.insertIndex
  const trackId = addTrack(canvas.canvasId, targetPanelId, insertIndex, 'zones')
  if (!trackId) throw new Error('Could not create the zonation track')
  updateTrackProperties(canvas.canvasId, targetPanelId, trackId, {
    label: dataset.name,
    zoneDatasetId: dataset.id,
    zoneDatasetName: dataset.name,
    zoneWellId: payload.wellId,
    zoneWellName: payload.wellName,
    zoneEnvelopeTopMd: dataset.envelope_top_md,
    zoneEnvelopeBaseMd: dataset.envelope_base_md,
  })
  if (shouldInitializeViewport && Number.isFinite(dataset.envelope_top_md) && Number.isFinite(dataset.envelope_base_md) && dataset.envelope_top_md < dataset.envelope_base_md) {
    updatePanelViewport(canvas.canvasId, primaryPanel.panelId, {
      depthFrom: dataset.envelope_top_md,
      depthTo: dataset.envelope_base_md,
    })
  }
}

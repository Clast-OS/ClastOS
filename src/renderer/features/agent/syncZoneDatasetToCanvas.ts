import { useAppStore } from '../../shared/stores/appStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useCanvasStore } from '../../stores/canvasStore'
import { openWellCanvasTab } from '../../stores/wellCanvasTabs'

const text = (value: unknown) => typeof value === 'string' ? value : ''

export async function syncZoneDatasetToCanvas(params: Record<string, unknown>): Promise<void> {
  const datasetId = text(params.dataset_id)
  const wellId = text(params.well_id)
  if (!datasetId || !wellId) return
  await useProjectStore.getState().refreshProjectBrowser({ invalidateCanvas: false })
  const wellName = text(params.well_name) || useProjectStore.getState().wells.find((well) => well.well_id === wellId)?.well_name || wellId
  useAppStore.getState().setCurrentView('wellCanvas')
  const store = useCanvasStore.getState()
  store.setActiveWell(wellId, wellName)
  const canvasId = text(params.canvas_id) || await store.openWellCanvasForWell(wellId, wellName)
  store.setActiveCanvas(canvasId)
  openWellCanvasTab(canvasId)
  const canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId)
  const track = canvas?.panels.flatMap((panel) => panel.tracks).find((item) => item.trackType === 'zones' && item.zoneDatasetId === datasetId)
  if (!canvas) return
  if (!track) {
    const panel = canvas.panels[canvas.panels.length - 1] ?? canvas.panels[0]
    if (!panel) return
    const trackId = store.addTrack(canvasId, panel.panelId, panel.tracks.length, 'zones')
    if (!trackId) return
    store.updateTrackProperties(canvasId, panel.panelId, trackId, {
      label: text(params.dataset_name) || 'Zonation',
      zoneDatasetId: datasetId,
      zoneDatasetName: text(params.dataset_name) || 'Zonation',
      zoneWellId: wellId,
      zoneWellName: wellName,
      zoneEnvelopeTopMd: typeof params.envelope_top_md === 'number' ? params.envelope_top_md : null,
      zoneEnvelopeBaseMd: typeof params.envelope_base_md === 'number' ? params.envelope_base_md : null,
    })
  }
  await useCanvasStore.getState().saveCanvasesToDB()
}

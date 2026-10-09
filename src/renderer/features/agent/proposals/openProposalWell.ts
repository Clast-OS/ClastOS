import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { openWellCanvasTab } from '../../../stores/wellCanvasTabs'

/** Bring the proposed well onto the canvas without touching the panel's
 * UI-action dispatcher. Mirrors the navigate_to_well steps. */
export async function openProposalWell(wellId: string, wellName?: string): Promise<void> {
  if (!wellId) return
  const known = useProjectStore.getState().wells.find((well) => well.well_id === wellId)
  const name = wellName || known?.well_name || wellId
  useAppStore.getState().setCurrentView('wellCanvas')
  useAppStore.getState().setSelection([], wellId, 'agent')
  useCanvasStore.getState().setActiveWell(wellId, name)
  const canvasId = await useCanvasStore.getState().openWellCanvasForWell(wellId, name)
  openWellCanvasTab(canvasId, name)
}

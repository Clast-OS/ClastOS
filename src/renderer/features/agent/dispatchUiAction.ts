import { useImportWizardStore } from '../import-wizard'
import { useCanvasStore } from '../../stores/canvasStore'
import { useAppStore } from '../../shared/stores/appStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { openWellCanvasTab } from '../../stores/wellCanvasTabs'
import { syncZoneDatasetToCanvas } from './syncZoneDatasetToCanvas'
import { dispatchCrossplotUiAction } from './crossplotUiAction'
import { dispatchHistogramUiAction } from './histogramUiAction'
import type { AgentUiAction } from './types'

const getString = (value: unknown) => typeof value === 'string' ? value : ''

export async function dispatchAgentUiAction(action: AgentUiAction): Promise<void> {
  if (await dispatchCrossplotUiAction(action)) return
  if (await dispatchHistogramUiAction(action)) return
  if (action.action === 'switch_view') {
    const view = action.params.view
    if (view === 'home' || view === 'wellCanvas' || view === 'analysis' || view === 'workflow' || view === 'settings') {
      useAppStore.getState().setCurrentView(view)
    }
    return
  }
  if (action.action === 'open_settings') {
    useAppStore.getState().setCurrentView('settings')
    return
  }
  if (action.action === 'open_import_wizard') {
    const wellId = getString(action.params.well_id)
    if (wellId) useImportWizardStore.getState().setSelectedWell(wellId)
    useImportWizardStore.getState().open()
    return
  }
  if (action.action === 'open_agent_panel') {
    useAppStore.getState().setAgentPanelOpen(true)
    return
  }
  if (action.action === 'navigate_to_well') {
    const wellId = getString(action.params.well_id)
    const named = getString(action.params.well_name)
    const known = useProjectStore.getState().wells.find((well) => well.well_id === wellId)
    const wellName = named || known?.well_name || wellId
    useAppStore.getState().setCurrentView('wellCanvas')
    if (!wellId) return
    useAppStore.getState().setSelection([], wellId, 'agent')
    useCanvasStore.getState().setActiveWell(wellId, wellName)
    const canvasId = await useCanvasStore.getState().openWellCanvasForWell(wellId, wellName)
    openWellCanvasTab(canvasId, wellName)
    return
  }
  if (action.action === 'reload_canvases') {
    const canvasId = getString(action.params.canvas_id)
    useAppStore.getState().setCurrentView('wellCanvas')
    await useCanvasStore.getState().loadCanvasesFromDB()
    if (canvasId) {
      const canvasName = useCanvasStore.getState().canvases.find((canvas) => canvas.canvasId === canvasId)?.name
      openWellCanvasTab(canvasId, canvasName)
    }
    return
  }
  if (action.action === 'sync_zone_dataset') {
    await syncZoneDatasetToCanvas(action.params)
  }
}

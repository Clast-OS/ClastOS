import { afterEach, describe, expect, it, vi } from 'vitest'
import { dispatchAgentUiAction } from './dispatchUiAction'
import { useImportWizardStore } from '../import-wizard'
import { useCanvasStore } from '../../stores/canvasStore'
import { useSelectionStore } from '../../shared/stores/selectionStore'
import { useAppStore } from '../../shared/stores/appStore'
import { useProjectStore } from '../../shared/stores/projectStore'

afterEach(() => vi.restoreAllMocks())

describe('dispatchAgentUiAction', () => {
  it('opens the import wizard through the real store action', async () => {
    const open = vi.fn()
    useImportWizardStore.setState({ open, setSelectedWell: vi.fn() })
    await dispatchAgentUiAction({ action: 'open_import_wizard', params: {} })
    expect(open).toHaveBeenCalledOnce()
  })

  it('opens the requested well in the well canvas', async () => {
    const setActiveWell = vi.fn()
    const openWellCanvasForWell = vi.fn(async () => 'canvas-1')
    useCanvasStore.setState({ setActiveWell, openWellCanvasForWell })
    useProjectStore.setState({ wells: [{ well_id: 'well-1', well_name: 'A-1', datasets: [] }] })
    await dispatchAgentUiAction({ action: 'navigate_to_well', params: { well_id: 'well-1' } })
    expect(useAppStore.getState().currentView).toBe('wellCanvas')
    expect(setActiveWell).toHaveBeenCalledWith('well-1', 'A-1')
    expect(openWellCanvasForWell).toHaveBeenCalledWith('well-1', 'A-1')
    expect(useSelectionStore.getState().selectedWellId).toBe('well-1')
  })

  it('reloads canvases after an agent canvas edit', async () => {
    const loadCanvasesFromDB = vi.fn(async () => undefined)
    const setActiveCanvas = vi.fn()
    useCanvasStore.setState({ loadCanvasesFromDB, setActiveCanvas })
    await dispatchAgentUiAction({ action: 'reload_canvases', params: { canvas_id: 'canvas-1' } })
    expect(useAppStore.getState().currentView).toBe('wellCanvas')
    expect(loadCanvasesFromDB).toHaveBeenCalledOnce()
    expect(setActiveCanvas).toHaveBeenCalledWith('canvas-1')
  })
})

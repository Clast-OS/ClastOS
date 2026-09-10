// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppInitialization } from './useAppInitialization'
import { useCanvasStore } from '../stores/canvasStore'
import { useProjectStore } from '../shared/stores/projectStore'

vi.mock('./useBackendAuth', () => ({
  useBackendAuth: () => ({ backendStatus: 'Backend connected' }),
}))

vi.mock('./useFileDragDrop', () => ({
  useFileDragDrop: () => ({
    isDragging: false,
    handleDragOver: vi.fn(),
    handleDragLeave: vi.fn(),
    handleDrop: vi.fn(),
  }),
  useProjectsHomeSetup: () => ({
    showHomeSetup: false,
    handleHomeSetupComplete: vi.fn(),
  }),
}))

const baseProject = {
  project_id: 'project-1',
  project_name: 'Demo',
  location: '/tmp/demo',
  coordinate_system: 'EPSG:4326',
  unit_system: 'm' as const,
}

afterEach(() => {
  useProjectStore.setState({
    activeProject: null,
    currentProject: null,
    currentProjectPath: null,
    isProjectOpen: false,
    isRestoringProject: false,
    wells: [],
    workflows: [],
  })
  useCanvasStore.setState({
    canvases: [],
    activeCanvasId: null,
    activeWellId: null,
    activeWellName: null,
    selectedTrackId: null,
    selectedCurveInstanceId: null,
    selectedCurveInstanceIds: [],
    inspectorItem: null,
    cursorDepth: null,
    isPropertiesPanelOpen: false,
    crosshairEnabled: true,
    saveStatusByCanvasId: {},
    isDirty: {},
  } as never)
})

describe('useAppInitialization', () => {
  it('keeps the current session visible while canvases refresh in the background', async () => {
    const resetCanvasState = vi.fn()
    const loadCanvasesFromDB = vi.fn(() => new Promise<void>(() => undefined))

    useProjectStore.setState({
      activeProject: baseProject,
      currentProject: baseProject,
      currentProjectPath: baseProject.location,
      isProjectOpen: true,
      isRestoringProject: false,
    })
    useCanvasStore.setState({
      canvases: [{ canvasId: 'canvas-1', name: 'Well Canvas 1', panels: [] }],
      resetCanvasState,
      loadCanvasesFromDB,
    } as never)

    const { result } = renderHook(() => useAppInitialization())

    await waitFor(() => expect(loadCanvasesFromDB).toHaveBeenCalledOnce())
    expect(resetCanvasState).not.toHaveBeenCalled()
    expect(result.current.isRestoringProject).toBe(false)
  })
})

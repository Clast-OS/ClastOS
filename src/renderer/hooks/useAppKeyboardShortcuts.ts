import { useEffect } from 'react'
import { useProjectStore } from '../shared/stores/projectStore'
import { useCanvasStore } from '../stores/canvasStore'
import { useWorkspaceStore } from '../stores/workspaceStore'

interface UseAppKeyboardShortcutsParams {
  getNextCanvasName: () => string
}

export function useAppKeyboardShortcuts({ getNextCanvasName }: UseAppKeyboardShortcutsParams) {
  const currentProject = useProjectStore((s) => s.currentProject)
  const createCanvas = useCanvasStore((s) => s.createCanvas)

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      if (!currentProject) return

      if (e.key === '1') {
        e.preventDefault()
        useWorkspaceStore.getState().openDocument({
          id: `well-canvas-${Date.now()}`,
          type: 'well_canvas',
          title: 'Well Canvas',
        }, 'pane-left')
        return
      }

      if (e.key === '2') {
        e.preventDefault()
        const n = useWorkspaceStore.getState().panes['pane-right']?.documents.length ?? 0
        useWorkspaceStore.getState().openDocument({
          id: `crossplot-${Date.now()}`,
          type: 'crossplot',
          title: `Crossplot ${n + 1}`,
        }, 'pane-right')
        return
      }

      if (e.key === '3') {
        e.preventDefault()
        useWorkspaceStore.getState().openDocument({
          id: `workflow-${Date.now()}`,
          type: 'workflow',
          title: 'Workflow',
        }, 'pane-right')
        return
      }

      if (e.key === '[') {
        e.preventDefault()
        useWorkspaceStore.getState().toggleProjectBrowser()
        return
      }

      if (e.key === ']') {
        e.preventDefault()
        useWorkspaceStore.getState().toggleProperties()
        return
      }

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        const canvasId = createCanvas(getNextCanvasName())
        useCanvasStore.getState().setActiveCanvas(canvasId)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [createCanvas, currentProject, getNextCanvasName])
}

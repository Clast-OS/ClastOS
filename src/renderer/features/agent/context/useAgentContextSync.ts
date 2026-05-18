import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { useWorkflowStore } from '../../../stores/workflowStore'
import { putAgentContext, resetAgentContext } from '../api'
import { buildUiStateSnapshot } from './buildUiStateSnapshot'

export const useAgentContextSync = () => {
  const app = useAppStore(useShallow((s) => ({ currentView: s.currentView, selectedWellId: s.selectedWellId })))
  const project = useProjectStore(useShallow((s) => ({ id: s.currentProject?.project_id ?? null, path: s.currentProjectPath })))
  const propertiesType = usePropertiesStore((s) => s.context?.type ?? null)
  const canvas = useCanvasStore(useShallow((s) => ({
    activeCanvasId: s.activeCanvasId, activeWellId: s.activeWellId, selectedCurveInstanceId: s.selectedCurveInstanceId, dirty: Object.values(s.isDirty).some(Boolean),
  })))
  const workflow = useWorkflowStore(useShallow((s) => ({ activeWorkflowId: s.activeWorkflowId, total: s.workflows.length })))

  useEffect(() => {
    if (!project.id) {
      void resetAgentContext().catch(() => undefined)
      return
    }
    const timer = window.setTimeout(() => {
      void putAgentContext(buildUiStateSnapshot('passive')).catch(() => undefined)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [app, canvas, project.id, project.path, propertiesType, workflow])
}

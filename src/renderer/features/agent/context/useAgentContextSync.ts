import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { useWorkflowStore } from '../../../stores/workflowStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { putAgentContext, resetAgentContext } from '../api'
import { buildUiStateSnapshot } from './buildUiStateSnapshot'
import { getPropertiesTargetId } from './selectionContext'

export const useAgentContextSync = () => {
  const app = useAppStore(useShallow((s) => ({
    currentView: s.currentView, selectedDepths: s.selectedDepths.join('|'), selectedWellId: s.selectedWellId,
    dataDirectory: s.dataDirectory,
  })))
  const project = useProjectStore(useShallow((s) => ({ id: s.currentProject?.project_id ?? null, path: s.currentProjectPath })))
  const properties = usePropertiesStore(useShallow((s) => ({
    type: s.context?.type ?? null, target: getPropertiesTargetId(s.context),
  })))
  const canvas = useCanvasStore(useShallow((s) => ({
    activeCanvasId: s.activeCanvasId, activeWellId: s.activeWellId,
    selectedCurveInstanceId: s.selectedCurveInstanceId,
    linkedSelectionAt: s.linkedSelection.updatedAt,
    canvasKey: s.canvases.map((c) => `${c.canvasId}:${c.masterViewport.depthFrom}:${c.masterViewport.depthTo}:${
      c.panels.flatMap((p) => p.tracks).flatMap((t) => t.curves.filter((curve) => curve.visible).map((curve) => curve.instanceId)).join('|')
    }`).join(';'),
    dirty: Object.values(s.isDirty).some(Boolean),
  })))
  const workflow = useWorkflowStore(useShallow((s) => ({ activeWorkflowId: s.activeWorkflowId, total: s.workflows.length })))
  const workspace = useWorkspaceStore(useShallow((s) => ({
    activeWorkspaceId: s.activeWorkspaceId,
    activeLayout: s.workspaces.find((item) => item.id === s.activeWorkspaceId)?.layout ?? null,
  })))

  useEffect(() => {
    if (!project.id) {
      void resetAgentContext().catch(() => undefined)
      return
    }
    const timer = window.setTimeout(() => {
      void putAgentContext(buildUiStateSnapshot('passive')).catch(() => undefined)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [app, canvas, project.id, project.path, properties, workflow, workspace])
}

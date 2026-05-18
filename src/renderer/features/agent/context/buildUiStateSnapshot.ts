import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { useWorkflowStore } from '../../../stores/workflowStore'
import { getDatasetId, getDirectCurveId, getPropertiesTargetId, getWorkflowNodeId } from './selectionContext'
import type { SnapshotSource, UIStateSnapshot } from './types'
import { getActiveCanvas, getCurveIdByInstance, getViewportSnapshot } from './viewportSnapshot'

export const buildUiStateSnapshot = (source: SnapshotSource): UIStateSnapshot => {
  const app = useAppStore.getState()
  const project = useProjectStore.getState()
  const properties = usePropertiesStore.getState().context
  const canvasState = useCanvasStore.getState()
  const workflow = useWorkflowStore.getState()
  const activeCanvas = getActiveCanvas(canvasState.canvases, canvasState.activeCanvasId)
  const viewport = getViewportSnapshot(activeCanvas)
  const selectedCurveId = getDirectCurveId(properties)
    ?? getCurveIdByInstance(activeCanvas, canvasState.selectedCurveInstanceId)
  const dirty = Object.values(canvasState.isDirty).some(Boolean)
  const selectedNodeId = getWorkflowNodeId(properties)

  return {
    snapshot_version: 1,
    snapshot_id: globalThis.crypto.randomUUID(),
    created_at: new Date().toISOString(),
    source,
    project_context: {
      project_id: project.currentProject?.project_id ?? null,
      active_project_name: project.currentProject?.project_name ?? null,
      working_directory: project.currentProjectPath ?? project.currentProject?.location ?? null,
      unit_system: project.currentProject?.unit_system ?? null,
      active_view: app.currentView,
    },
    active_hierarchy: {
      well_id: app.selectedWellId ?? canvasState.activeWellId ?? null,
      dataset_id: getDatasetId(properties),
      selected_zone_id: null,
      selected_curve_id: selectedCurveId,
      selected_workflow_node_id: selectedNodeId,
      canvas_id: canvasState.activeCanvasId,
    },
    viewport_state: {
      active_canvas_id: canvasState.activeCanvasId,
      visible_curve_ids: viewport.visible_curve_ids,
      track_scales: viewport.track_scales,
      depth_range: { ...viewport.depth_range, unit: project.currentProject?.unit_system ?? null },
    },
    selection_context: {
      active_workflow_id: workflow.activeWorkflowId,
      selected_node_id: selectedNodeId,
      properties_type: properties?.type ?? null,
      properties_target_id: getPropertiesTargetId(properties),
    },
    app_lifecycle: { is_dirty: dirty, pending_edits_exist: dirty },
  }
}

import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { useWorkflowStore } from '../../../stores/workflowStore'
import { getCanvasCurveInstanceId, getDatasetId, getDirectCurveId, getPropertiesTargetId, getWorkflowNodeId } from './selectionContext'
import { getSelectedDepthRange } from './selectedDepthRange'
import type { SnapshotSource, UIStateSnapshot } from './types'
import { getActiveWorkspaceContext } from './workspaceContext'
import { getActiveCanvas, getCurveByInstance, getPrimaryWell, getViewportSnapshot } from './viewportSnapshot'

export const buildUiStateSnapshot = (source: SnapshotSource): UIStateSnapshot => {
  const app = useAppStore.getState()
  const project = useProjectStore.getState()
  const properties = usePropertiesStore.getState().context
  const canvasState = useCanvasStore.getState()
  const workflow = useWorkflowStore.getState()
  const workspace = getActiveWorkspaceContext()
  const activeCanvasId = workspace.activeCanvasId ?? canvasState.activeCanvasId
  const activeCanvas = getActiveCanvas(canvasState.canvases, activeCanvasId)
  const viewport = getViewportSnapshot(activeCanvas)
  const curveInstanceId = getCanvasCurveInstanceId(properties) ?? canvasState.selectedCurveInstanceId
  const selectedCurve = getCurveByInstance(activeCanvas, curveInstanceId)
  const selectedDepthRange = getSelectedDepthRange(app.selectedDepths, canvasState.linkedSelection)
  const primaryWell = getPrimaryWell(activeCanvas)
  const selectedCurveId = getDirectCurveId(properties) ?? selectedCurve?.curveId ?? null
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
      active_view: workspace.activeView ?? app.currentView,
    },
    active_hierarchy: {
      well_id: selectedCurve?.wellId ?? canvasState.activeWellId ?? primaryWell.wellId ?? app.selectedWellId,
      well_name: selectedCurve?.wellName ?? canvasState.activeWellName ?? primaryWell.wellName,
      dataset_id: getDatasetId(properties),
      selected_zone_id: null,
      selected_curve_id: selectedCurveId,
      selected_curve_name: selectedCurve?.curveName ?? null,
      selected_workflow_node_id: selectedNodeId,
      canvas_id: activeCanvasId,
    },
    viewport_state: {
      active_canvas_id: activeCanvasId,
      visible_curve_ids: viewport.visible_curve_ids,
      track_scales: viewport.track_scales,
      depth_range: { ...viewport.depth_range, unit: project.currentProject?.unit_system ?? null },
    },
    selection_context: {
      active_workflow_id: workspace.activeWorkflowId ?? workflow.activeWorkflowId,
      selected_node_id: selectedNodeId,
      properties_type: properties?.type ?? null,
      properties_target_id: getPropertiesTargetId(properties),
      selected_depth_range: { ...selectedDepthRange, unit: project.currentProject?.unit_system ?? null },
    },
    app_lifecycle: { is_dirty: dirty, pending_edits_exist: dirty },
  }
}

import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { useWorkflowStore } from '../../../stores/workflowStore'
import { useHistogramStore } from '../../histogram/histogramStore'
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
  const crossplot = useCrossplotStore.getState()
  const histogram = useHistogramStore.getState()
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
  const shouldIncludeCrossplot = workspace.activeTab?.component === 'crossplot'
    || workspace.activeView === 'analysis'
    || app.currentView === 'analysis'
  const activeCrossplot = shouldIncludeCrossplot
    ? crossplot.charts.find((chart) => chart.chartId === crossplot.activeChartId) ?? crossplot.charts[0] ?? null
    : null
  const histogramDocumentId = workspace.activeTab?.component === 'histogram'
    ? workspace.activeTab.documentId
    : properties?.type === 'histogram_document'
      ? properties.documentId
      : app.currentView === 'analysis' && Object.keys(histogram.documents).length === 1
        ? Object.keys(histogram.documents)[0] ?? null
        : null
  const activeHistogram = histogramDocumentId ? histogram.documents[histogramDocumentId] ?? null : null

  return {
    snapshot_version: 1,
    snapshot_id: globalThis.crypto.randomUUID(),
    created_at: new Date().toISOString(),
    source,
    project_context: {
      project_id: project.currentProject?.project_id ?? null,
      active_project_name: project.currentProject?.project_name ?? null,
      working_directory: project.currentProjectPath ?? project.currentProject?.location ?? null,
      data_directory: app.dataDirectory ?? null,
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
    crossplot_context: activeCrossplot
      ? {
          chart_id: activeCrossplot.chartId,
          chart_name: activeCrossplot.name,
          x_curve: activeCrossplot.xCurve ? { curve_id: activeCrossplot.xCurve.curveId, curve_name: activeCrossplot.xCurve.curveName } : null,
          y_curve: activeCrossplot.yCurve ? { curve_id: activeCrossplot.yCurve.curveId, curve_name: activeCrossplot.yCurve.curveName } : null,
          color_curve: activeCrossplot.colorCurve ? { curve_id: activeCrossplot.colorCurve.curveId, curve_name: activeCrossplot.colorCurve.curveName } : null,
          color_by: activeCrossplot.colorBy,
          interval_mode: activeCrossplot.intervalMode ?? null,
          zone_dataset_name: activeCrossplot.zoneDatasetName ?? null,
          zone_names: [...(activeCrossplot.zoneNames ?? [])],
          selection_tool: crossplot.selectionTool,
          selected_well_ids: [...new Set(activeCrossplot.datasets.map((dataset) => dataset.wellId))],
          selected_dataset_ids: activeCrossplot.datasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])),
          datasets: activeCrossplot.datasets.map((dataset) => ({
            selection_id: dataset.selectionId,
            well_id: dataset.wellId,
            well_name: dataset.wellName,
            dataset_id: dataset.datasetId,
            dataset_name: dataset.datasetName,
          })),
          filters: activeCrossplot.filters.map((filter) => ({ ...filter })),
          trendlines: activeCrossplot.trendlines.map((trendline) => ({ ...trendline })),
          endpoint_lines: (activeCrossplot.userNodeEndpointLines ?? []).map((line) => ({
            line_id: line.id,
            label: line.label,
            scoped_row_key: line.scopedRowKey ?? null,
            points: line.points.map((point) => ({
              point_id: point.id,
              label: point.label,
              x: point.x,
              y: point.y,
              x_param_id: point.xHandle.paramId,
              y_param_id: point.yHandle.paramId,
            })),
          })),
          selected_depths: [...app.selectedDepths],
        }
      : null,
    histogram_context: activeHistogram
      ? {
          document_id: histogramDocumentId,
          chart_name: histogramDocumentId,
          curve: activeHistogram.config.curve ? { curve_id: activeHistogram.config.curve.curveId, curve_name: activeHistogram.config.curve.curveName } : null,
          interval_mode: activeHistogram.config.intervalMode ?? null,
          zone_dataset_name: activeHistogram.config.zoneDatasetName ?? null,
          zone_names: [...(activeHistogram.config.zoneNames ?? [])],
          selected_well_ids: [...new Set(activeHistogram.config.datasets.map((dataset) => dataset.wellId))],
          selected_dataset_ids: activeHistogram.config.datasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])),
          datasets: activeHistogram.config.datasets.map((dataset) => ({
            selection_id: dataset.selectionId,
            well_id: dataset.wellId,
            well_name: dataset.wellName,
            dataset_id: dataset.datasetId,
            dataset_name: dataset.datasetName,
          })),
          filters: activeHistogram.config.filters.map((filter) => ({ ...filter })),
        }
      : null,
  }
}

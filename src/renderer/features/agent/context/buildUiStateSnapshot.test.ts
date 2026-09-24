import { afterEach, describe, expect, it } from 'vitest'
import { buildUiStateSnapshot } from './buildUiStateSnapshot'
import { useAppStore } from '../../../shared/stores/appStore'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplot/crossplotStore.defaults'
import { useHistogramStore } from '../../histogram/histogramStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { defaultWorkspaceState } from '../../../stores/workspaceState'
import { useWorkflowStore } from '../../../stores/workflowStore'

afterEach(() => {
  const initialChart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1')
  useAppStore.setState({ currentView: 'home', selectedWellId: null })
  useCrossplotStore.setState({
    charts: [initialChart],
    activeChartId: initialChart.chartId,
    crossplotData: new Map(),
    crossplotLoading: {},
    crossplotError: {},
    distributionStats: new Map(),
    selectionTool: 'pan',
    selectionColor: 'var(--color-error)',
    selectionAction: 'add',
  })
  useHistogramStore.setState({ documents: {} })
  useProjectStore.setState({ currentProject: null, currentProjectPath: null })
  usePropertiesStore.setState({ context: null })
  useCanvasStore.setState({ canvases: [], activeCanvasId: null, activeWellId: null, selectedCurveInstanceId: null, isDirty: {} })
  usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
  useWorkspaceStore.setState(defaultWorkspaceState())
  useWorkflowStore.setState({ activeWorkflowId: null, workflows: [] })
})

describe('buildUiStateSnapshot', () => {
  it('captures the active project, selection, and viewport state', () => {
    useAppStore.setState({ currentView: 'wellCanvas', selectedWellId: 'well-1' })
    useProjectStore.setState({
      currentProject: { project_id: 'project-1', project_name: 'Demo', location: '/tmp/demo', coordinate_system: 'EPSG:4326', unit_system: 'ft' },
      currentProjectPath: '/tmp/demo',
    })
    usePropertiesStore.setState({ context: { type: 'workflow_node', workflowId: 'wf-1', nodeId: 'node-1' } })
    useCanvasStore.setState({
      activeCanvasId: 'canvas-1',
      activeWellId: 'well-1',
      selectedCurveInstanceId: 'inst-1',
      isDirty: { 'canvas-1': true },
      canvases: [{
        canvasId: 'canvas-1',
        name: 'Canvas 1',
        createdAt: '2026-05-18T00:00:00Z',
        updatedAt: '2026-05-18T00:00:00Z',
        masterViewport: { depthFrom: 1000, depthTo: 1100 },
        panels: [{
          panelId: 'panel-1',
          name: 'Panel 1',
          depthTrack: { width: 80 },
          viewport: { depthFrom: 1000, depthTo: 1100 },
          linkedToMaster: true,
          tracks: [{ trackId: 'track-1', trackType: 'curve', width: 120, label: 'GR', curves: [{ instanceId: 'inst-1', curveId: 'curve-1', curveName: 'GR', wellId: 'well-1', wellName: 'Well 1', color: '#fff', lineWidth: 1, opacity: 1, scaleMin: 0, scaleMax: 150, scaleType: 'linear', scaleReversed: false, visible: true, unit: 'gAPI' }] }],
        }],
      }],
    })
    useWorkflowStore.setState({ activeWorkflowId: 'wf-1', workflows: [] })

    const snapshot = buildUiStateSnapshot('send_atomic')

    expect(snapshot.project_context.project_id).toBe('project-1')
    expect(snapshot.project_context.data_directory).toBeNull()

    useAppStore.setState({ dataDirectory: '/data/logs' })
    expect(buildUiStateSnapshot('send_atomic').project_context.data_directory).toBe('/data/logs')
    useAppStore.setState({ dataDirectory: null })
    expect(snapshot.active_hierarchy.well_id).toBe('well-1')
    expect(snapshot.active_hierarchy.well_name).toBe('Well 1')
    expect(snapshot.active_hierarchy.selected_curve_id).toBe('curve-1')
    expect(snapshot.active_hierarchy.selected_curve_name).toBe('GR')
    expect(snapshot.viewport_state.visible_curve_ids).toEqual(['curve-1'])
    expect(snapshot.viewport_state.depth_range).toEqual({ top: 1000, base: 1100, unit: 'ft' })
    expect(snapshot.selection_context.selected_depth_range).toEqual({
      top: null,
      base: null,
      unit: 'ft',
      source: null,
    })
    expect(snapshot.selection_context.selected_node_id).toBe('node-1')
    expect(snapshot.app_lifecycle.pending_edits_exist).toBe(true)
  })

  it('includes active crossplot context for analysis follow-up commands', () => {
    const defaults = defaultWorkspaceState()
    useAppStore.setState({ currentView: 'analysis', selectedDepths: ['well-1|1000.5'] })
    useProjectStore.setState({
      currentProject: { project_id: 'project-1', project_name: 'Demo', location: '/tmp/demo', coordinate_system: 'EPSG:4326', unit_system: 'ft' },
      currentProjectPath: '/tmp/demo',
      wells: [{ well_id: 'well-1', well_name: 'Well 1', datasets: [{ id: 'dataset-1', name: 'Raw LAS', dataset_type: 'log', curves: [] }] }],
    })
    usePlotInstanceStore.setState({ hasHydrated: true, instances: { 'crossplot-1': { documentId: 'crossplot-1', type: 'crossplot', config: {}, mountedAt: 1 } } })
    useWorkspaceStore.setState({
      ...useWorkspaceStore.getState(),
      workspaces: [{
        ...defaults.workspaces[0],
        layout: { global: {}, borders: [], layout: { type: 'row', children: [{ type: 'tabset', active: true, selected: 0, children: [{ type: 'tab', id: 'crossplot-1', component: 'crossplot' }] }] } },
      }],
      activeWorkspaceId: defaults.activeWorkspaceId,
    })
    useCrossplotStore.setState({
      ...useCrossplotStore.getState(),
      activeChartId: 'chart-agent',
      selectionTool: 'brush',
      charts: [{
        ...useCrossplotStore.getState().charts[0],
        chartId: 'chart-agent',
        name: 'RHOB vs NPHI',
        datasets: [{ selectionId: 'dataset:dataset-1', wellId: 'well-1', wellName: 'Well 1', datasetId: 'dataset-1', datasetName: 'Raw LAS', color: '#fff', visible: true }],
        xCurve: { curveId: 'curve-rhob', curveName: 'RHOB' },
        yCurve: { curveId: 'curve-nphi', curveName: 'NPHI' },
        colorCurve: { curveId: 'curve-gr', curveName: 'GR' },
        colorBy: 'curve',
        filters: [{ filterId: 'f-1', type: 'depth_range', label: 'Depth 1000 - 1010', enabled: true, logic: 'AND', inverted: false, color: null, depthFrom: 1000, depthTo: 1010 }],
        trendlines: [{ trendlineId: 't-1', label: 'Linear', type: 'linear', applyTo: 'all', visible: true, color: '#fff' }],
      }],
    })

    const snapshot = buildUiStateSnapshot('send_atomic')

    expect(snapshot.crossplot_context?.chart_id).toBe('chart-agent')
    expect(snapshot.crossplot_context?.x_curve?.curve_name).toBe('RHOB')
    expect(snapshot.crossplot_context?.selected_well_ids).toEqual(['well-1'])
    expect(snapshot.crossplot_context?.selected_dataset_ids).toEqual(['dataset-1'])
    expect(snapshot.crossplot_context?.selection_tool).toBe('brush')
    expect(snapshot.crossplot_context?.selected_depths).toEqual(['well-1|1000.5'])
  })

  it('keeps crossplot context when analysis is active without a crossplot workspace tab', () => {
    useAppStore.setState({ currentView: 'analysis' })
    useProjectStore.setState({
      currentProject: { project_id: 'project-1', project_name: 'Demo', location: '/tmp/demo', coordinate_system: 'EPSG:4326', unit_system: 'ft' },
      currentProjectPath: '/tmp/demo',
    })
    useCrossplotStore.setState({
      ...useCrossplotStore.getState(),
      activeChartId: 'chart-agent',
      charts: [{
        ...useCrossplotStore.getState().charts[0],
        chartId: 'chart-agent',
        name: 'NPHI vs RHOB',
        datasets: [{ selectionId: 'well:well-1', wellId: 'well-1', wellName: 'L05-07', datasetId: null, datasetName: 'All datasets', color: '#fff', visible: true }],
        xCurve: { curveId: 'curve-rhob', curveName: 'RHOB' },
        yCurve: { curveId: 'curve-nphi', curveName: 'NPHI' },
      }],
    })

    const snapshot = buildUiStateSnapshot('send_atomic')

    expect(snapshot.crossplot_context?.chart_id).toBe('chart-agent')
    expect(snapshot.crossplot_context?.datasets[0]?.well_name).toBe('L05-07')
  })

  it('includes active histogram context for analysis follow-up commands', () => {
    const defaults = defaultWorkspaceState()
    useAppStore.setState({ currentView: 'analysis' })
    usePlotInstanceStore.setState({ hasHydrated: true, instances: { 'hist-1': { documentId: 'hist-1', type: 'histogram', config: {}, mountedAt: 1 } } })
    useWorkspaceStore.setState({
      ...useWorkspaceStore.getState(),
      workspaces: [{
        ...defaults.workspaces[0],
        layout: { global: {}, borders: [], layout: { type: 'row', children: [{ type: 'tabset', active: true, selected: 0, children: [{ type: 'tab', id: 'hist-1', component: 'histogram' }] }] } },
      }],
      activeWorkspaceId: defaults.activeWorkspaceId,
    })
    useHistogramStore.setState({
      documents: {
        'hist-1': {
          config: {
            curve: { curveId: 'curve-gr', curveName: 'GR' },
            datasets: [{ selectionId: 'well:well-1', wellId: 'well-1', wellName: 'L05-07', datasetId: null, datasetName: 'All datasets', color: '#fff', visible: true }],
            filters: [],
            intervalMode: 'full',
            zoneDatasetName: null,
            zoneNames: [],
            xMin: null,
            xMax: null,
            xLog: false,
            binCount: 50,
            normalize: 'count',
            groupMode: 'well',
            renderMode: 'bars',
          },
          data: null,
          loading: false,
          error: null,
        },
      },
    })

    const snapshot = buildUiStateSnapshot('send_atomic')

    expect(snapshot.histogram_context?.document_id).toBe('hist-1')
    expect(snapshot.histogram_context?.curve?.curve_name).toBe('GR')
    expect(snapshot.histogram_context?.datasets[0]?.well_name).toBe('L05-07')
  })
})

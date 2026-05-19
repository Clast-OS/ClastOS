import { afterEach, describe, expect, it } from 'vitest'
import { buildUiStateSnapshot } from './buildUiStateSnapshot'
import { useAppStore } from '../../../shared/stores/appStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { useWorkflowStore } from '../../../stores/workflowStore'

afterEach(() => {
  useAppStore.setState({ currentView: 'home', selectedWellId: null })
  useProjectStore.setState({ currentProject: null, currentProjectPath: null })
  usePropertiesStore.setState({ context: null })
  useCanvasStore.setState({ canvases: [], activeCanvasId: null, activeWellId: null, selectedCurveInstanceId: null, isDirty: {} })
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
})

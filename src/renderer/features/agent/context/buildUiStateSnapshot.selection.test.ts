import { afterEach, describe, expect, it } from 'vitest'
import { buildUiStateSnapshot } from './buildUiStateSnapshot'
import { useAppStore } from '../../../shared/stores/appStore'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplot/crossplotStore.defaults'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { defaultWorkspaceState } from '../../../stores/workspaceState'

afterEach(() => {
  const initialChart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1')
  useAppStore.setState({ selectedDepths: [], selectedWellId: null })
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
  useProjectStore.setState({ currentProject: null, currentProjectPath: null })
  usePropertiesStore.setState({ context: null })
  useCanvasStore.setState({ canvases: [], activeCanvasId: null, activeWellId: null, activeWellName: null, selectedCurveInstanceId: null, linkedSelection: { sourceCanvasId: null, depthFrom: null, depthTo: null, curveInstanceIds: [], updatedAt: null }, isDirty: {} })
  usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
  useWorkspaceStore.setState(defaultWorkspaceState())
})

describe('buildUiStateSnapshot selection context', () => {
  it('prefers the Properties curve target and selected depth range', () => {
    useAppStore.setState({ currentView: 'wellCanvas', selectedWellId: 'stale-well', selectedDepths: ['well-2|1040', 'well-2|1010'] })
    useProjectStore.setState({ currentProject: { project_id: 'project-1', project_name: 'Demo', location: '/tmp/demo', coordinate_system: 'EPSG:4326', unit_system: 'ft' } })
    usePropertiesStore.setState({ context: { type: 'curve', canvasId: 'canvas-1', trackId: 'track-1', instanceId: 'inst-2' } })
    useCanvasStore.setState({
      activeCanvasId: 'canvas-1',
      activeWellId: 'well-1',
      activeWellName: 'Well 1',
      selectedCurveInstanceId: 'inst-1',
      isDirty: {},
      canvases: [{
        canvasId: 'canvas-1', name: 'Canvas 1', createdAt: '', updatedAt: '',
        masterViewport: { depthFrom: 1000, depthTo: 1100 },
        panels: [{ panelId: 'panel-1', name: 'Panel 1', depthTrack: { width: 80 }, viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true, tracks: [{
          trackId: 'track-1', trackType: 'curve', width: 120, curves: [
            curve('inst-1', 'curve-1', 'GR', 'well-1', 'Well 1'),
            curve('inst-2', 'curve-2', 'SP', 'well-2', 'Well 2'),
          ],
        }] }],
      }],
    })

    const snapshot = buildUiStateSnapshot('send_atomic')

    expect(snapshot.active_hierarchy.well_id).toBe('well-2')
    expect(snapshot.active_hierarchy.well_name).toBe('Well 2')
    expect(snapshot.active_hierarchy.selected_curve_id).toBe('curve-2')
    expect(snapshot.active_hierarchy.selected_curve_name).toBe('SP')
    expect(snapshot.selection_context.selected_depth_range).toEqual({ top: 1010, base: 1040, unit: 'ft', source: 'linked_depths' })
  })
})

function curve(instanceId: string, curveId: string, curveName: string, wellId: string, wellName: string) {
  return { instanceId, curveId, curveName, wellId, wellName, color: '#fff', lineWidth: 1 as const, opacity: 1, scaleMin: 0, scaleMax: 150, scaleType: 'linear' as const, scaleReversed: false, visible: true }
}

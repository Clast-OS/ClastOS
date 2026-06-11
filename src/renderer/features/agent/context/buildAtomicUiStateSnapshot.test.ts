import { afterEach, describe, expect, it } from 'vitest'
import { buildAtomicUiStateSnapshot } from './buildAtomicUiStateSnapshot'
import { useAppStore } from '../../../shared/stores/appStore'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplot/crossplotStore.defaults'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useCanvasStore } from '../../../stores/canvasStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { defaultWorkspaceState } from '../../../stores/workspaceState'

afterEach(() => {
  const initialChart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1')
  useAppStore.setState({ currentView: 'home', selectedDepths: [], selectedWellId: null })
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
  useProjectStore.setState({ currentProject: null, currentProjectPath: null, wells: [] })
  useCanvasStore.setState({ canvases: [], activeCanvasId: null, activeWellId: null, activeWellName: null, selectedCurveInstanceId: null, linkedSelection: { sourceCanvasId: null, depthFrom: null, depthTo: null, curveInstanceIds: [], updatedAt: null }, isDirty: {} })
  usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
  useWorkspaceStore.setState(defaultWorkspaceState())
})

describe('buildAtomicUiStateSnapshot', () => {
  it('includes active crossplot context when the user sends a follow-up from analysis', () => {
    const defaults = defaultWorkspaceState()
    useAppStore.setState({ currentView: 'analysis' })
    useProjectStore.setState({
      currentProject: { project_id: 'project-1', project_name: 'Demo', location: '/tmp/demo', coordinate_system: 'EPSG:4326', unit_system: 'ft' },
      currentProjectPath: '/tmp/demo',
      wells: [{ well_id: 'well-1', well_name: 'L05-07', datasets: [] }],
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
      charts: [{
        ...useCrossplotStore.getState().charts[0],
        chartId: 'chart-agent',
        name: 'RHOB vs NPHI',
        datasets: [{ selectionId: 'well:well-1', wellId: 'well-1', wellName: 'L05-07', datasetId: null, datasetName: 'All datasets', color: '#fff', visible: true }],
        xCurve: { curveId: 'curve-rhob', curveName: 'RHOB' },
        yCurve: { curveId: 'curve-nphi', curveName: 'NPHI' },
      }],
    })

    const snapshot = buildAtomicUiStateSnapshot()

    expect(snapshot.source).toBe('send_atomic')
    expect(snapshot.crossplot_context?.chart_id).toBe('chart-agent')
    expect(snapshot.crossplot_context?.chart_name).toBe('RHOB vs NPHI')
    expect(snapshot.crossplot_context?.datasets[0]?.well_name).toBe('L05-07')
  })
})

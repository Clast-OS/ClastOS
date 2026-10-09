import { afterEach, describe, expect, it, vi } from 'vitest'
import { dispatchAgentUiAction } from './dispatchUiAction'
import { useImportWizardStore } from '../import-wizard'
import { useCanvasStore } from '../../stores/canvasStore'
import { useAppStore } from '../../shared/stores/appStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { defaultWorkspaceState } from '../../stores/workspaceState'
import { useCrossplotStore } from '../crossplot/crossplotStore'
import { CROSSPLOT_STORE_DEFAULTS } from '../crossplot/crossplotStore.defaults'
import { useHistogramStore } from '../histogram/histogramStore'

afterEach(() => {
  vi.restoreAllMocks()
  const initialChart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1')
  useWorkspaceStore.setState(defaultWorkspaceState())
  usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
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
})

describe('dispatchAgentUiAction', () => {
  it('opens the import wizard through the real store action', async () => {
    const open = vi.fn()
    useImportWizardStore.setState({ open, setSelectedWell: vi.fn() })
    await dispatchAgentUiAction({ action: 'open_import_wizard', params: {} })
    expect(open).toHaveBeenCalledOnce()
  })

  it('opens the requested well in the well canvas', async () => {
    const setActiveWell = vi.fn()
    const openWellCanvasForWell = vi.fn(async () => 'canvas-1')
    useCanvasStore.setState({ setActiveWell, openWellCanvasForWell })
    useProjectStore.setState({ wells: [{ well_id: 'well-1', well_name: 'A-1', datasets: [] }] })
    await dispatchAgentUiAction({ action: 'navigate_to_well', params: { well_id: 'well-1' } })
    expect(useAppStore.getState().currentView).toBe('wellCanvas')
    expect(setActiveWell).toHaveBeenCalledWith('well-1', 'A-1')
    expect(openWellCanvasForWell).toHaveBeenCalledWith('well-1', 'A-1')
    expect(useAppStore.getState().selectedWellId).toBe('well-1')
  })

  it('reloads canvases after an agent canvas edit', async () => {
    const loadCanvasesFromDB = vi.fn(async () => undefined)
    const setActiveCanvas = vi.fn()
    const openPlotInWorkspace = vi.fn(() => 'well_canvas-1')
    useCanvasStore.setState({ canvases: [], loadCanvasesFromDB, setActiveCanvas })
    useWorkspaceStore.setState({ ...useWorkspaceStore.getState(), openPlotInWorkspace })
    await dispatchAgentUiAction({ action: 'reload_canvases', params: { canvas_id: 'canvas-1' } })
    expect(useAppStore.getState().currentView).toBe('wellCanvas')
    expect(loadCanvasesFromDB).toHaveBeenCalledOnce()
    expect(openPlotInWorkspace).toHaveBeenCalledWith('well_canvas', { name: 'Well Canvas', config: { canvasId: 'canvas-1' } })
    expect(setActiveCanvas).toHaveBeenCalledWith('canvas-1')
  })

  it('opens and seeds a crossplot from an agent action', async () => {
    const openPlotInWorkspace = vi.fn()
    useWorkspaceStore.setState({ ...useWorkspaceStore.getState(), openPlotInWorkspace })
    useProjectStore.setState({ wells: [{ well_id: 'well-1', well_name: 'A-1', datasets: [{ id: 'dataset-1', name: 'Raw LAS', dataset_type: 'log', curves: [] }] }] })

    await dispatchAgentUiAction({
      action: 'open_crossplot',
      params: {
        chart_name: 'RHOB vs NPHI',
        datasets: [{ well_id: 'well-1', well_name: 'A-1', dataset_id: 'dataset-1', dataset_name: 'Raw LAS' }],
        x_curve: { curve_id: 'curve-rhob', curve_name: 'RHOB', quantity_type: 'bulk_density' },
        y_curve: { curve_id: 'curve-nphi', curve_name: 'NPHI', quantity_type: 'neutron_porosity' },
        color_curve: { curve_id: 'curve-gr', curve_name: 'GR' },
        color_by: 'curve',
        show_mineral_lines: true,
      },
    })

    const active = useCrossplotStore.getState().charts.find((chart) => chart.chartId === useCrossplotStore.getState().activeChartId)
    expect(useAppStore.getState().currentView).toBe('analysis')
    expect(openPlotInWorkspace).toHaveBeenCalledWith('crossplot', { name: 'RHOB vs NPHI' })
    expect(active?.xCurve?.curveName).toBe('RHOB')
    expect(active?.yCurve?.curveName).toBe('NPHI')
    expect(active?.colorCurve?.curveName).toBe('GR')
    expect(active?.datasets[0]?.datasetId).toBe('dataset-1')
    expect(active?.showMineralLines).toBe(true)
  })

  it('does not create a second chart for duplicate open_crossplot actions in the same turn', async () => {
    const openPlotInWorkspace = vi.fn()
    useWorkspaceStore.setState({ ...useWorkspaceStore.getState(), openPlotInWorkspace })
    useProjectStore.setState({ wells: [{ well_id: 'well-1', well_name: 'A-1', datasets: [{ id: 'dataset-1', name: 'Raw LAS', dataset_type: 'log', curves: [] }] }] })
    const action = {
      action: 'open_crossplot',
      params: {
        chart_name: 'RHOB vs NPHI',
        datasets: [{ well_id: 'well-1', well_name: 'A-1', dataset_id: 'dataset-1', dataset_name: 'Raw LAS' }],
        x_curve: { curve_id: 'curve-rhob', curve_name: 'RHOB', quantity_type: 'bulk_density' },
        y_curve: { curve_id: 'curve-nphi', curve_name: 'NPHI', quantity_type: 'neutron_porosity' },
        color_by: 'well',
      },
    } as const

    await dispatchAgentUiAction(action)
    await dispatchAgentUiAction(action)

    expect(openPlotInWorkspace).toHaveBeenCalledTimes(1)
    expect(useCrossplotStore.getState().charts.filter((chart) => chart.name === 'RHOB vs NPHI').length).toBe(1)
  })

  it('opens and seeds a histogram from an agent action', async () => {
    const openPlotInWorkspace = vi.fn()
    useWorkspaceStore.setState({ ...useWorkspaceStore.getState(), openPlotInWorkspace })
    useProjectStore.setState({ wells: [{ well_id: 'well-1', well_name: 'A-1', datasets: [{ id: 'dataset-1', name: 'Raw LAS', dataset_type: 'log', curves: [] }] }] })

    await dispatchAgentUiAction({
      action: 'open_histogram',
      params: {
        chart_name: 'GR Histogram',
        datasets: [{ well_id: 'well-1', well_name: 'A-1', dataset_id: 'dataset-1', dataset_name: 'Raw LAS' }],
        curve: { curve_id: 'curve-gr', curve_name: 'GR' },
        bin_count: 40,
        normalize: 'percent',
        group_mode: 'combined',
        render_mode: 'line',
      },
    })

    expect(useAppStore.getState().currentView).toBe('analysis')
    expect(openPlotInWorkspace).toHaveBeenCalledOnce()
    expect(openPlotInWorkspace.mock.calls[0]?.[0]).toBe('histogram')
    const options = openPlotInWorkspace.mock.calls[0]?.[1] as {
      name: string
      config: Record<string, unknown> & { datasets: Array<{ datasetId?: string | null; wellName?: string }> }
    }
    expect(options.name).toBe('GR Histogram')
    const config = options.config
    expect(config.binCount).toBe(40)
    expect(config.curve).toEqual({ curveId: 'curve-gr', curveName: 'GR' })
    expect(config.groupMode).toBe('combined')
    expect(config.normalize).toBe('percent')
    expect(config.renderMode).toBe('line')
    expect(config.datasets[0]?.datasetId).toBe('dataset-1')
    expect(config.datasets[0]?.wellName).toBe('A-1')
  })

  it('appends a well to an active histogram from an agent action', async () => {
    useProjectStore.setState({
      wells: [
        { well_id: 'well-1', well_name: 'L05-07', datasets: [] },
        { well_id: 'well-2', well_name: 'L05-06', datasets: [] },
      ],
    })
    useHistogramStore.setState({
      documents: {
        'hist-1': {
          config: {
            curve: { curveId: 'curve-gr', curveName: 'GR' },
            datasets: [{ selectionId: 'well:well-1', wellId: 'well-1', wellName: 'L05-07', datasetId: null, datasetName: 'All datasets', color: '#111', visible: true }],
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

    await dispatchAgentUiAction({
      action: 'update_histogram',
      params: {
        document_id: 'hist-1',
        dataset_mode: 'append',
        datasets: [{ well_id: 'well-2', well_name: 'L05-06', dataset_id: null, dataset_name: 'All datasets' }],
      },
    })

    const datasets = useHistogramStore.getState().documents['hist-1']?.config.datasets
    expect(datasets?.map((dataset) => dataset.wellName)).toEqual(['L05-07', 'L05-06'])
  })

  it('applies follow-up crossplot filter and trendline actions', async () => {
    const chart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1')
    useCrossplotStore.setState({
      ...useCrossplotStore.getState(),
      charts: [{ ...chart, chartId: 'chart-1' }],
      activeChartId: 'chart-1',
    })

    await dispatchAgentUiAction({
      action: 'add_crossplot_filter',
      params: {
        chart_id: 'chart-1',
        filter: { filter_id: 'filter-1', type: 'depth_range', label: 'Depth 1000 - 1010', enabled: true, logic: 'AND', inverted: false, depth_from: 1000, depth_to: 1010 },
      },
    })
    await dispatchAgentUiAction({
      action: 'add_crossplot_trendline',
      params: {
        chart_id: 'chart-1',
        trendline: { trendline_id: 'trend-1', type: 'linear', label: 'Linear', apply_to: 'all', visible: true, color: '#fff' },
      },
    })

    const active = useCrossplotStore.getState().charts.find((item) => item.chartId === 'chart-1')
    expect(active?.filters.length).toBe(1)
    expect(active?.filters[0]?.depthFrom).toBe(1000)
    expect(active?.trendlines.length).toBe(1)
    expect(active?.trendlines[0]?.type).toBe('linear')
  })

  it('updates user-node endpoint values on the active crossplot', async () => {
    const chart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Endpoint Crossplot')
    useCrossplotStore.setState({
      ...useCrossplotStore.getState(),
      charts: [{
        ...chart,
        chartId: 'chart-1',
        userNodeEndpointLines: [
          {
            id: 'well-1:full',
            label: 'Well 1 / Full interval',
            color: '#06B6D4',
            scopedRowKey: 'well-1:full',
            points: [{
              id: 'nphi_shale:rhob_shale',
              label: 'shale',
              x: 0.35,
              y: 2.7,
              xHandle: { id: 'x:nphi_shale', axis: 'x', inputId: 'nphi', paramId: 'nphi_shale', sourceId: 'nphi_shale_source', manualId: 'nphi_shale_manual', label: 'NPHI Shale' },
              yHandle: { id: 'y:rhob_shale', axis: 'y', inputId: 'rhob', paramId: 'rhob_shale', sourceId: 'rhob_shale_source', manualId: 'rhob_shale_manual', label: 'RHOB Shale' },
            }],
          },
          {
            id: 'well-2:full',
            label: 'Well 2 / Full interval',
            color: '#F97316',
            scopedRowKey: 'well-2:full',
            points: [{
              id: 'nphi_shale:rhob_shale',
              label: 'shale',
              x: 0.32,
              y: 2.68,
              xHandle: { id: 'x:nphi_shale', axis: 'x', inputId: 'nphi', paramId: 'nphi_shale', sourceId: 'nphi_shale_source', manualId: 'nphi_shale_manual', label: 'NPHI Shale' },
              yHandle: { id: 'y:rhob_shale', axis: 'y', inputId: 'rhob', paramId: 'rhob_shale', sourceId: 'rhob_shale_source', manualId: 'rhob_shale_manual', label: 'RHOB Shale' },
            }],
          },
        ],
      }],
      activeChartId: 'chart-1',
    })

    await dispatchAgentUiAction({
      action: 'update_crossplot_endpoint',
      params: {
        chart_id: 'chart-1',
        input_term: 'nphi',
        endpoint_term: 'shale',
        value: 0.45,
        commit: false,
      },
    })

    const active = useCrossplotStore.getState().charts.find((item) => item.chartId === 'chart-1')
    expect(active?.userNodeEndpointLines?.map((line) => line.points[0]?.x)).toEqual([0.45, 0.45])
    expect(active?.userNodeEndpointLines?.map((line) => line.points[0]?.y)).toEqual([2.7, 2.68])
  })
})

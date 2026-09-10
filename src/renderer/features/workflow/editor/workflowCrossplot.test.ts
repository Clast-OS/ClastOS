// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useAppStore } from '../../../shared/stores/appStore'
import { defaultWorkspaceState } from '../../../stores/workspaceState'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { useWorkflowStore } from '../store'
import { CrossplotScopePanel } from './components/CrossplotScopePanel'
import { CrossplotNode } from './nodes/crossplot'
import { PickettPlotNode } from './nodes/pickett'
import { launchWorkflowCrossplotNode } from './workflowCrossplot'

const selection = {
  well_ids: ['w1'],
  dataset_name_filter: ['Main'],
  curve_name_filter: [],
  interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
}
const requirements = [
  { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
  { axis: 'measurement', value: 'deep_resistivity', source: 'manual_override' },
] as const

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('workflow crossplot launcher', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: projectWells() })
    useWorkspaceStore.setState(defaultWorkspaceState())
    usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
    useCrossplotStore.setState({
      charts: [],
      activeChartId: null,
      crossplotData: new Map(),
      crossplotLoading: {},
      crossplotError: {},
      distributionStats: new Map(),
    })
  })

  it('has explicit X/Y inputs and uses the warning color', () => {
    expect(CrossplotNode.inputs.map((input) => input.id)).toEqual(['x', 'y'])
    expect(CrossplotNode.inputs.map((input) => input.required)).toEqual([true, true])
    expect(CrossplotNode.color).toBe('var(--color-warning)')
  })

  it('registers Pickett Plot as a Crossplot-style log-log plot node', () => {
    expect(PickettPlotNode.displayName).toBe('Pickett Plot')
    expect(PickettPlotNode.inputs.map((input) => input.name)).toEqual(['R_t curve', 'Porosity curve'])
    expect(PickettPlotNode.defaultConfig.xAxisTerm).toBe('deep_resistivity')
    expect(PickettPlotNode.defaultConfig.yAxisTerm).toBe('porosity')
    expect(PickettPlotNode.defaultConfig.xLog).toBe(true)
    expect(PickettPlotNode.defaultConfig.yLog).toBe(true)
    expect(PickettPlotNode.defaultConfig.xMin).toBe(0.2)
    expect(PickettPlotNode.defaultConfig.xMax).toBe(2000)
    expect(PickettPlotNode.defaultConfig.yMin).toBe(0.01)
    expect(PickettPlotNode.defaultConfig.yMax).toBe(1)
    expect(PickettPlotNode.defaultConfig.pickettEnabled).toBe(true)
    expect(PickettPlotNode.defaultConfig.pickettRw).toBe(0.1)
    expect(PickettPlotNode.defaultConfig.pickettM).toBe(2)
    expect(PickettPlotNode.defaultConfig.pickettN).toBe(2)
  })

  it('opens a crossplot from connected X and Y curve inputs without a scope edge', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const xId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const yId = state.addNode(workflowId, 'vshale', { x: 0, y: 120 })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: xId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: yId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, xId, { result: curveOutput('vsh1', 'VSH_ND', 'vshale') })
    state.updateNodeOutputs(workflowId, yId, { result: curveOutput('ild1', 'ILD', 'deep_resistivity') })

    const documentId = launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(documentId?.startsWith('crossplot-')).toBe(true)
    expect(chart.name).toBe('VSH_ND vs ILD')
    expect(chart.xCurve).toEqual({ curveId: 'vsh1', curveName: 'VSH_ND' })
    expect(chart.yCurve).toEqual({ curveId: 'ild1', curveName: 'ILD' })
    expect(chart.datasets.map((dataset) => dataset.selectionId)).toEqual(['dataset:d1'])
    expect(state.getNode(workflowId, crossplotId)?.status).toBe('done')
  })

  it('opens a Pickett plot with Archie saturation lines enabled', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const rtId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const phiId = state.addNode(workflowId, 'vshale', { x: 0, y: 120 })
    const pickettId = state.addNode(workflowId, 'plot_pickett', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: rtId, sourcePortId: 'result', targetNodeId: pickettId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: phiId, sourcePortId: 'result', targetNodeId: pickettId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, rtId, { result: curveOutput('rt1', 'RT', 'deep_resistivity') })
    state.updateNodeOutputs(workflowId, phiId, { result: curveOutput('phie1', 'PHIE', 'effective_porosity') })

    const documentId = launchWorkflowCrossplotNode(workflowId, pickettId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(documentId?.startsWith('crossplot-')).toBe(true)
    expect(chart.name).toBe('Pickett Plot: RT vs PHIE')
    expect(chart.xLog).toBe(true)
    expect(chart.yLog).toBe(true)
    expect(chart.xMin).toBe(0.2)
    expect(chart.xMax).toBe(2000)
    expect(chart.yMin).toBe(0.01)
    expect(chart.yMax).toBe(1)
    expect(chart.pickettOverlay?.enabled).toBe(true)
    expect(chart.pickettOverlay?.rw).toBe(0.1)
    expect(chart.pickettOverlay?.a).toBe(1)
    expect(chart.pickettOverlay?.m).toBe(2)
    expect(chart.pickettOverlay?.n).toBe(2)
    expect(chart.pickettOverlay?.saturationLines).toEqual([1, 0.8, 0.6, 0.4, 0.2, 0.01])
    expect(state.getNode(workflowId, pickettId)?.status).toBe('done')
  })

  it('normalizes stale generic axis overrides when launching a Pickett plot', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const rtId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const phiId = state.addNode(workflowId, 'vshale', { x: 0, y: 120 })
    const pickettId = state.addNode(workflowId, 'plot_pickett', { x: 1, y: 0 })
    const node = state.getNode(workflowId, pickettId)
    state.updateNodeConfig(workflowId, pickettId, {
      ...(node?.config ?? {}),
      xLog: false,
      yLog: false,
      xMin: 0.17,
      xMax: 9.28,
      yMin: 0.45,
      yMax: -0.15,
      yReversed: true,
    })
    state.addEdge(workflowId, { sourceNodeId: rtId, sourcePortId: 'result', targetNodeId: pickettId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: phiId, sourcePortId: 'result', targetNodeId: pickettId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, rtId, { result: curveOutput('rt1', 'ILD', 'deep_resistivity') })
    state.updateNodeOutputs(workflowId, phiId, { result: curveOutput('nphi1', 'NPHI', 'neutron_porosity') })
    useCrossplotStore.setState({ crossplotData: new Map([['open-chart', crossplotDataFixture(17)]]) })

    launchWorkflowCrossplotNode(workflowId, pickettId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(useCrossplotStore.getState().crossplotData.get('open-chart')?.total_points).toBe(17)
    expect(chart.xLog).toBe(true)
    expect(chart.yLog).toBe(true)
    expect(chart.xMin).toBe(0.2)
    expect(chart.xMax).toBe(2000)
    expect(chart.yMin).toBe(0.01)
    expect(chart.yMax).toBe(1)
    expect(chart.yReversed).toBe(false)
  })

  it('opens a Pickett plot with one connected axis and one scoped picker axis', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const parentId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    const pickettId = state.addNode(workflowId, 'plot_pickett', { x: 2, y: 0 })
    const node = state.getNode(workflowId, pickettId)
    state.updateNodeConfig(workflowId, pickettId, { ...(node?.config ?? {}), yAxisTerm: 'NPHI' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: parentId, targetPortId: 'scope' })
    state.addEdge(workflowId, { sourceNodeId: parentId, sourcePortId: 'result', targetNodeId: pickettId, targetPortId: 'x' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    state.updateNodeOutputs(workflowId, parentId, { result: curveOutput('rt1', 'RT', 'deep_resistivity') })

    const documentId = launchWorkflowCrossplotNode(workflowId, pickettId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(documentId?.startsWith('crossplot-')).toBe(true)
    expect(chart.xCurve).toEqual({ curveId: 'rt1', curveName: 'RT' })
    expect(chart.yCurve).toEqual({ curveId: 'nphi1', curveName: 'NPHI' })
    expect(chart.pickettOverlay?.enabled).toBe(true)
    expect(state.getNode(workflowId, pickettId)?.status).toBe('done')
  })

  it('opens a crossplot with a Scope Oracle output connected to a curve axis', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const xId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 120 }, { selection, requirement: requirements[1], requirements: [requirements[1]] })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: xId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, xId, { result: curveOutput('vsh1', 'VSH_ND', 'vshale') })
    state.updateNodeOutputs(workflowId, scopeId, { scope: singleAxisScopeOutput() })

    const documentId = launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(documentId?.startsWith('crossplot-')).toBe(true)
    expect(chart.name).toBe('VSH_ND vs RT')
    expect(chart.xCurve).toEqual({ curveId: 'vsh1', curveName: 'VSH_ND' })
    expect(chart.yCurve).toEqual({ curveId: 'rt1', curveName: 'RT' })
    expect(chart.datasets.map((dataset) => dataset.selectionId)).toEqual(['dataset:d1'])
    expect(state.getNode(workflowId, crossplotId)?.status).toBe('done')
  })

  it('uses the crossplot axis term to pick a curve from connected Scope Oracle rows', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const xId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 120 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    const node = state.getNode(workflowId, crossplotId)
    state.updateNodeConfig(workflowId, crossplotId, { ...(node?.config ?? {}), yAxisTerm: 'RT' })
    state.addEdge(workflowId, { sourceNodeId: xId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, xId, { result: curveOutput('vsh1', 'VSH_ND', 'vshale') })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })

    launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(chart.xCurve).toEqual({ curveId: 'vsh1', curveName: 'VSH_ND' })
    expect(chart.yCurve).toEqual({ curveId: 'rt1', curveName: 'RT' })
  })

  it('keeps connected axis datasets when a saved dataset filter exists', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const xId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const yId = state.addNode(workflowId, 'vshale', { x: 0, y: 120 })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    const node = state.getNode(workflowId, crossplotId)
    state.updateNodeConfig(workflowId, crossplotId, { ...(node?.config ?? {}), selectedDatasetIds: ['d1'] })
    state.addEdge(workflowId, { sourceNodeId: xId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: yId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, xId, { result: curveOutput('vsh1', 'VSH_ND', 'vshale', 'output-dataset') })
    state.updateNodeOutputs(workflowId, yId, { result: curveOutput('ild1', 'ILD', 'deep_resistivity', 'd1') })

    launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(chart.xCurve).toEqual({ curveId: 'vsh1', curveName: 'VSH_ND' })
    expect(chart.yCurve).toEqual({ curveId: 'ild1', curveName: 'ILD' })
    expect(chart.datasets.map((dataset) => dataset.datasetId).sort()).toEqual(['d1', 'output-dataset'])
  })

  it('requires both explicit axis ports when either one is connected', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const xId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: xId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'x' })
    state.updateNodeOutputs(workflowId, xId, { result: curveOutput('vsh1', 'VSH_ND', 'vshale') })

    expect(launchWorkflowCrossplotNode(workflowId, crossplotId)).toBe(null)
    expect(state.getNode(workflowId, crossplotId)?.error).toBe('Connect both X and Y curve inputs, or leave both axes to the scoped picker.')
  })

  it('opens a crossplot seeded from a connected Scope node', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })

    const documentId = launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(documentId?.startsWith('crossplot-')).toBe(true)
    expect(chart.name).toBe('GR vs RT')
    expect(chart.xCurve?.curveName).toBe('GR')
    expect(chart.yCurve?.curveName).toBe('RT')
    expect(chart.datasets.map((dataset) => dataset.selectionId)).toEqual(['dataset:d1'])
    expect(state.getNode(workflowId, crossplotId)?.status).toBe('done')
  })

  it('walks back through a parent node to reuse the parent scope', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const parentId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 2, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: parentId, targetPortId: 'scope' })
    state.addEdge(workflowId, { sourceNodeId: parentId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })

    launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(chart.datasets.map((dataset) => dataset.wellId)).toEqual(['w1'])
    expect(chart.xCurve?.curveName).toBe('GR')
    expect(chart.yCurve?.curveName).toBe('RT')
  })

  it('shows inherited scope without the Scope-node blocked pass card', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
      await Promise.resolve()
    })

    expect(host.textContent).toContain('Crossplot Scope')
    expect(host.textContent).toContain('Open Crossplot')
    expect(host.textContent).toContain('Datasets')
    expect(host.textContent).toContain('Axes Configuration')
    expect(host.textContent).toContain('Reference Lines')
    expect(host.textContent).toContain('X-Axis')
    expect(host.textContent).toContain('Y-Axis')
    expect((host.querySelector('input[aria-label="X-Axis curve search"]') as HTMLInputElement).value).toBe('')
    expect((host.querySelector('input[aria-label="Y-Axis curve search"]') as HTMLInputElement).value).toBe('')
    expect(host.textContent).not.toContain('Blocked')
    expect(host.textContent).not.toContain('Pass to')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows crossplot properties from explicit X/Y inputs without a scope edge', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const xId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const yId = state.addNode(workflowId, 'vshale', { x: 0, y: 120 })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: xId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: yId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, xId, { result: curveOutput('gr1', 'GR', 'gamma_ray') })
    state.updateNodeOutputs(workflowId, yId, { result: curveOutput('rt1', 'RT', 'deep_resistivity') })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
      await Promise.resolve()
    })

    expect(host.textContent).toContain('Datasets')
    expect(host.textContent).toContain('Axes Configuration')
    expect(host.textContent).toContain('Reference Lines')
    expect((host.querySelector('input[aria-label="X-Axis curve search"]') as HTMLInputElement).value).toBe('GR')
    expect((host.querySelector('input[aria-label="Y-Axis curve search"]') as HTMLInputElement).value).toBe('RT')
    expect(host.textContent).not.toContain('Connect X and Y curve inputs')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows Pickett line controls without generic reference lines', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const rtId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const phiId = state.addNode(workflowId, 'vshale', { x: 0, y: 120 })
    const pickettId = state.addNode(workflowId, 'plot_pickett', { x: 1, y: 0 })
    const node = state.getNode(workflowId, pickettId)
    state.updateNodeConfig(workflowId, pickettId, {
      ...(node?.config ?? {}),
      xLog: false,
      yLog: false,
      xMin: 0.17,
      xMax: 9.28,
      yMin: 0.45,
      yMax: -0.15,
      yReversed: true,
    })
    state.addEdge(workflowId, { sourceNodeId: rtId, sourcePortId: 'result', targetNodeId: pickettId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: phiId, sourcePortId: 'result', targetNodeId: pickettId, targetPortId: 'y' })
    state.updateNodeOutputs(workflowId, rtId, { result: curveOutput('rt1', 'RT', 'deep_resistivity') })
    state.updateNodeOutputs(workflowId, phiId, { result: curveOutput('phie1', 'PHIE', 'effective_porosity') })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: pickettId }))
      await Promise.resolve()
    })

    expect(host.textContent).toContain('Pickett Lines')
    expect(host.textContent).toContain('Water saturation lines')
    expect(host.textContent).not.toContain('Reference Lines')
    const logBoxes = Array.from(host.querySelectorAll('input[type="checkbox"]')).filter((item) => item.parentElement?.textContent?.includes('Log')) as HTMLInputElement[]
    const reverseBoxes = Array.from(host.querySelectorAll('input[type="checkbox"]')).filter((item) => item.parentElement?.textContent?.includes('Reverse')) as HTMLInputElement[]
    expect(logBoxes.map((box) => box.checked)).toEqual([true, true])
    expect(reverseBoxes.map((box) => box.checked)).toEqual([false, false])
    expect((host.querySelector('input[aria-label="X minimum"]') as HTMLInputElement).value).toBe('0.2')
    expect((host.querySelector('input[aria-label="X maximum"]') as HTMLInputElement).value).toBe('2000')
    expect((host.querySelector('input[aria-label="Y minimum"]') as HTMLInputElement).value).toBe('0.01')
    expect((host.querySelector('input[aria-label="Y maximum"]') as HTMLInputElement).value).toBe('1')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('launches the crossplot from the properties button', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    useAppStore.setState({ backendPort: 56706 })
    useProjectStore.setState({ wells: projectWells(), refreshProjectBrowser: vi.fn(async () => undefined) })
    const originalElectronAPI = window.electronAPI
    window.electronAPI = { ...originalElectronAPI, getBackendPort: vi.fn(async () => 56706) }
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/workflow/run')) {
        return new Response(JSON.stringify({ nodes: [{ node_id: scopeId, status: 'done', outputs: { scope: scopeOutput() } }] }), { status: 200 })
      }
      return new Response(JSON.stringify(url.includes('/crossplot/mineral-lines') ? { lines: [] } : { points: [] }), { status: 200 })
    }) as typeof fetch
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    try {
      await act(async () => {
        root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
        await Promise.resolve()
      })
      await act(async () => {
        const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Open Crossplot') as HTMLButtonElement
        button.click()
        await Promise.resolve()
      })
      await waitFor(() => expect(useCrossplotStore.getState().charts.length).toBe(1))
    } finally {
      globalThis.fetch = originalFetch
      window.electronAPI = originalElectronAPI
    }

    const chart = useCrossplotStore.getState().charts[0]
    expect(chart.name).toBe('GR vs RT')
    expect(state.getNode(workflowId, crossplotId)?.status).toBe('done')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('refreshes the backend port before fetching launched crossplot points', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const refreshBackendPort = vi.fn(async () => 56706)
    useAppStore.setState({ backendPort: null, refreshBackendPort })
    const requestedUrls: string[] = []
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input))
      return new Response(JSON.stringify(String(input).includes('/crossplot/mineral-lines') ? { lines: [] } : { points: [] }), { status: 200 })
    }) as typeof fetch

    try {
      launchWorkflowCrossplotNode(workflowId, crossplotId)
      await waitFor(() => expect(requestedUrls.some((url) => url.includes('/crossplot/data'))).toBe(true))
    } finally {
      globalThis.fetch = originalFetch
    }

    expect(refreshBackendPort).toHaveBeenCalledTimes(1)
    expect(requestedUrls[0]).toContain('x_curve=GR')
    expect(requestedUrls[0]).toContain('y_curve=RT')
  })

  it('uses the selected X and Y curve inputs when launching', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
      await Promise.resolve()
    })

    await act(async () => {
      const xInput = host.querySelector('input[aria-label="X-Axis curve search"]') as HTMLInputElement
      setInputValue(xInput, 'res')
      xInput.dispatchEvent(new Event('input', { bubbles: true }))
      await Promise.resolve()
    })
    await act(async () => {
      const yInput = host.querySelector('input[aria-label="Y-Axis curve search"]') as HTMLInputElement
      setInputValue(yInput, 'gam')
      yInput.dispatchEvent(new Event('input', { bubbles: true }))
      await Promise.resolve()
    })
    await act(async () => {
      const reverseBoxes = Array.from(host.querySelectorAll('input[type="checkbox"]')).filter((item) => item.parentElement?.textContent?.includes('Reverse')) as HTMLInputElement[]
      const yReverse = reverseBoxes[1]
      yReverse.click()
      await Promise.resolve()
    })
    await act(async () => {
      const xMin = host.querySelector('input[aria-label="X minimum"]') as HTMLInputElement
      const xMax = host.querySelector('input[aria-label="X maximum"]') as HTMLInputElement
      setInputValue(xMin, '1.95')
      xMin.dispatchEvent(new Event('input', { bubbles: true }))
      setInputValue(xMax, '2.95')
      xMax.dispatchEvent(new Event('input', { bubbles: true }))
      await Promise.resolve()
    })

    launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(state.getNode(workflowId, crossplotId)?.config.xAxisTerm).toBe('res')
    expect(state.getNode(workflowId, crossplotId)?.config.yAxisTerm).toBe('gam')
    expect(chart.name).toBe('RT vs GR')
    expect(chart.xCurve?.curveName).toBe('RT')
    expect(chart.yCurve?.curveName).toBe('GR')
    expect(chart.yReversed).toBe(true)
    expect(chart.xMin).toBe(1.95)
    expect(chart.xMax).toBe(2.95)
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('searches all curves from the scoped project wells and datasets', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
      await Promise.resolve()
    })
    await act(async () => {
      const xInput = host.querySelector('input[aria-label="X-Axis curve search"]') as HTMLInputElement
      xInput.focus()
      setInputValue(xInput, 'sp')
      xInput.dispatchEvent(new Event('input', { bubbles: true }))
      await Promise.resolve()
    })

    expect(host.textContent).toContain('SP')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('lets datasets be deactivated before launching', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
      await Promise.resolve()
    })
    await act(async () => {
      const noneButtons = Array.from(host.querySelectorAll('button')).filter((button) => button.textContent === 'None')
      noneButtons[1].click()
      await Promise.resolve()
    })

    expect(state.getNode(workflowId, crossplotId)?.config.selectedDatasetIds).toEqual([])
    expect(launchWorkflowCrossplotNode(workflowId, crossplotId)).toBe(null)
    expect(state.getNode(workflowId, crossplotId)?.error).toBe('The connected inputs have no datasets to plot.')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('matches datasets like standalone crossplot while persisting concrete dataset ids', async () => {
    const state = useWorkflowStore.getState()
    useProjectStore.setState({ wells: multiProjectWells() })
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    const node = state.getNode(workflowId, crossplotId)
    state.updateNodeConfig(workflowId, crossplotId, { ...(node?.config ?? {}), xAxisTerm: 'GR', yAxisTerm: 'RT' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: multiScopeOutput() })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
      await Promise.resolve()
    })
    await act(async () => {
      const noneButtons = Array.from(host.querySelectorAll('button')).filter((button) => button.textContent === 'None')
      noneButtons[1].click()
      await Promise.resolve()
    })
    await act(async () => {
      const matchButtons = Array.from(host.querySelectorAll('button')).filter((button) => button.textContent === 'Match')
      matchButtons[1].click()
      await Promise.resolve()
    })

    expect(state.getNode(workflowId, crossplotId)?.config.selectedDatasetIds).toEqual(['d1', 'd2'])
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('persists left-tab axis, color, and reference-line controls into the launched chart', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(CrossplotScopePanel, { workflowId, nodeId: crossplotId }))
      await Promise.resolve()
    })
    await act(async () => {
      const inputs = host.querySelectorAll('input[aria-label$="Axis curve search"]')
      setInputValue(inputs[0] as HTMLInputElement, 'gam')
      inputs[0].dispatchEvent(new Event('input', { bubbles: true }))
      setInputValue(inputs[1] as HTMLInputElement, 'res')
      inputs[1].dispatchEvent(new Event('input', { bubbles: true }))
      await Promise.resolve()
    })
    await act(async () => {
      const swap = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Swap X/Y axes') as HTMLButtonElement
      swap.click()
      await Promise.resolve()
    })
    await act(async () => {
      const colorBy = host.querySelector('select') as HTMLSelectElement
      setSelectValue(colorBy, 'curve')
      colorBy.dispatchEvent(new Event('change', { bubbles: true }))
      await Promise.resolve()
    })
    await act(async () => {
      const colorInput = host.querySelector('input[aria-label="Z-Axis curve search"]') as HTMLInputElement
      setInputValue(colorInput, 'sp')
      colorInput.dispatchEvent(new Event('input', { bubbles: true }))
      const mineralToggle = Array.from(host.querySelectorAll('input[type="checkbox"]')).find((input) => input.parentElement?.textContent?.includes('Mineral lines')) as HTMLInputElement
      mineralToggle.click()
      await Promise.resolve()
    })

    launchWorkflowCrossplotNode(workflowId, crossplotId)
    const chart = useCrossplotStore.getState().charts[0]

    expect(state.getNode(workflowId, crossplotId)?.config.xAxisTerm).toBe('res')
    expect(state.getNode(workflowId, crossplotId)?.config.yAxisTerm).toBe('gam')
    expect(chart.xCurve?.curveName).toBe('RT')
    expect(chart.yCurve?.curveName).toBe('GR')
    expect(chart.colorBy).toBe('curve')
    expect(chart.colorCurve?.curveName).toBe('SP')
    expect(chart.showMineralLines).toBe(false)
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
}

function setSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set
  setter?.call(select, value)
}

function scopeOutput() {
  return {
    contract_version: '1.1',
    node: 'scope',
    emitted_at: '2026-06-10T00:00:00.000Z',
    requirement: requirements[0],
    requirements,
    selection,
    readiness: { status: 'ready', blockers: [], warnings: [] },
    summary: 'ready',
    resolved: [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'gr1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 0, zones: [] },
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'rt1', curve_name: 'RT', measurement: 'deep_resistivity', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 1, zones: [] },
    ],
  }
}

function singleAxisScopeOutput() {
  return {
    ...scopeOutput(),
    requirement: requirements[1],
    requirements: [requirements[1]],
    resolved: [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'rt1', curve_name: 'RT', measurement: 'deep_resistivity', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 0, zones: [] },
    ],
  }
}

function curveOutput(curveId: string, curveName: string, measurement: string, datasetId = 'd1') {
  return {
    curve_id: curveId,
    curve_name: curveName,
    measurement,
    well_id: 'w1',
    well_name: 'Well 1',
    dataset_id: datasetId,
    dataset_name: datasetId === 'd1' ? 'Main' : 'Workflow Output',
  }
}

function crossplotDataFixture(totalPoints: number) {
  return {
    wells: [],
    points: [],
    total_points: totalPoints,
    x_range: { min: 0.2, max: 2000 },
    y_range: { min: 0.01, max: 1 },
    c_range: { min: null, max: null },
    ambiguous_matches: [],
  }
}

function projectWells() {
  return [{
    well_id: 'w1',
    well_name: 'Well 1',
    datasets: [{
      id: 'd1',
      name: 'Main',
      dataset_type: 'raw',
      curves: [
        { curve_id: 'gr1', name: 'GR', curve_type: 'log', measurement: 'gamma_ray', standard_mnemonic: 'GR', point_count: 3 },
        { curve_id: 'rt1', name: 'RT', curve_type: 'log', measurement: 'deep_resistivity', standard_mnemonic: 'RT', point_count: 3 },
        { curve_id: 'nphi1', name: 'NPHI', curve_type: 'log', measurement: 'neutron_porosity', standard_mnemonic: 'NPHI', point_count: 3 },
        { curve_id: 'sp1', name: 'SP', curve_type: 'log', measurement: 'spontaneous_potential', standard_mnemonic: 'SP', point_count: 3 },
      ],
    }],
  }]
}

function multiScopeOutput() {
  return {
    ...scopeOutput(),
    resolved: [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Raw LAS', curve_id: 'gr1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 0, zones: [] },
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Raw LAS', curve_id: 'rt1', curve_name: 'RT', measurement: 'deep_resistivity', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 1, zones: [] },
      { well_id: 'w2', well_name: 'Well 2', dataset_id: 'd2', dataset_name: 'Raw LAS', curve_id: 'gr2', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 0, zones: [] },
      { well_id: 'w2', well_name: 'Well 2', dataset_id: 'd2', dataset_name: 'Raw LAS', curve_id: 'rt2', curve_name: 'RT', measurement: 'deep_resistivity', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 1, zones: [] },
      { well_id: 'w3', well_name: 'Well 3', dataset_id: 'd3', dataset_name: 'Core', curve_id: 'gr3', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 0, zones: [] },
    ],
  }
}

function multiProjectWells() {
  return [
    {
      well_id: 'w1',
      well_name: 'Well 1',
      datasets: [{
        id: 'd1',
        name: 'Raw LAS',
        dataset_type: 'raw',
        curves: [
          { curve_id: 'gr1', name: 'GR', curve_type: 'log', measurement: 'gamma_ray', standard_mnemonic: 'GR', point_count: 3 },
          { curve_id: 'rt1', name: 'RT', curve_type: 'log', measurement: 'deep_resistivity', standard_mnemonic: 'RT', point_count: 3 },
        ],
      }],
    },
    {
      well_id: 'w2',
      well_name: 'Well 2',
      datasets: [{
        id: 'd2',
        name: 'Raw LAS',
        dataset_type: 'raw',
        curves: [
          { curve_id: 'gr2', name: 'GR', curve_type: 'log', measurement: 'gamma_ray', standard_mnemonic: 'GR', point_count: 3 },
          { curve_id: 'rt2', name: 'RT', curve_type: 'log', measurement: 'deep_resistivity', standard_mnemonic: 'RT', point_count: 3 },
        ],
      }],
    },
    {
      well_id: 'w3',
      well_name: 'Well 3',
      datasets: [{
        id: 'd3',
        name: 'Core',
        dataset_type: 'core',
        curves: [
          { curve_id: 'gr3', name: 'GR', curve_type: 'log', measurement: 'gamma_ray', standard_mnemonic: 'GR', point_count: 3 },
        ],
      }],
    },
  ]
}

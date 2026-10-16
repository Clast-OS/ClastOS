// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { defaultWorkspaceState } from '../../../stores/workspaceState'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { useWorkflowStore } from '../store'
import { DepthAlignScopePanel } from './components/DepthAlignScopePanel'
import { getNodeByType, getNodesByCategory } from './nodes'
import { DepthAlignNode, WORKFLOW_DEPTH_ALIGN_NODE_TYPE } from './nodes/depthAlign'
import { launchWorkflowDepthAlignNode } from './workflowDepthAlign'
import type { DepthAlignConfig } from '../../depth-align/types'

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

const instanceConfig = (documentId: string) =>
  usePlotInstanceStore.getState().instances[documentId]?.config as DepthAlignConfig

describe('workflow depth alignment launcher', () => {
  beforeEach(() => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: projectWells() })
    useWorkspaceStore.setState(defaultWorkspaceState())
    usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
  })

  it('replaces the auto-adapted palette node with a bespoke view node', () => {
    const plotNodes = getNodesByCategory().Plot ?? []
    expect(plotNodes.map((node) => node.type)).toContain(WORKFLOW_DEPTH_ALIGN_NODE_TYPE)
    expect(getNodeByType('depth_align')).toBeUndefined()
    expect(DepthAlignNode.kind).toBe('view')
    expect(DepthAlignNode.inputs.map((input) => input.id)).toEqual(['reference', 'target'])
    expect(DepthAlignNode.inputs.map((input) => input.required)).toEqual([false, false])
    expect(DepthAlignNode.scopeHints?.autoAttachScope).toBe(true)
  })

  it('opens the depth alignment view from scope-resolved curve names', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const depthAlignId = state.addNode(workflowId, 'plot_depth_align', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: depthAlignId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const node = state.getNode(workflowId, depthAlignId)
    state.updateNodeConfig(workflowId, depthAlignId, { ...(node?.config ?? {}), referenceCurveName: 'GR', targetCurveName: 'RT' })

    const documentId = launchWorkflowDepthAlignNode(workflowId, depthAlignId)

    expect(documentId).toBeTruthy()
    const config = instanceConfig(documentId as string)
    expect(config.wellId).toBe('w1')
    expect(config.wellName).toBe('Well 1')
    expect(config.reference).toMatchObject({ curveId: 'gr1', curveName: 'GR', wellId: 'w1', wellName: 'Well 1' })
    expect(config.target).toMatchObject({ curveId: 'rt1', curveName: 'RT' })
    expect(state.getNode(workflowId, depthAlignId)?.status).toBe('done')
    expect((state.getNode(workflowId, depthAlignId)?.outputs.view as { documentId?: string })?.documentId).toBe(documentId)
  })

  it('opens from project-store picks without a scope edge', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const depthAlignId = state.addNode(workflowId, 'plot_depth_align', { x: 0, y: 0 })
    const node = state.getNode(workflowId, depthAlignId)
    state.updateNodeConfig(workflowId, depthAlignId, {
      ...(node?.config ?? {}),
      referenceCurveId: 'gr1', referenceCurveName: 'GR',
      targetCurveId: 'rt1', targetCurveName: 'RT',
    })

    const documentId = launchWorkflowDepthAlignNode(workflowId, depthAlignId)

    expect(documentId).toBeTruthy()
    expect(instanceConfig(documentId as string).reference?.curveId).toBe('gr1')
    expect(instanceConfig(documentId as string).target?.curveId).toBe('rt1')
    expect(state.getNode(workflowId, depthAlignId)?.status).toBe('done')
  })

  it('prefers a connected reference input over the picker', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const sourceId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const depthAlignId = state.addNode(workflowId, 'plot_depth_align', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: sourceId, sourcePortId: 'result', targetNodeId: depthAlignId, targetPortId: 'reference' })
    state.updateNodeOutputs(workflowId, sourceId, { result: curveOutput('vsh1', 'VSH_ND', 'vshale') })
    const node = state.getNode(workflowId, depthAlignId)
    state.updateNodeConfig(workflowId, depthAlignId, { ...(node?.config ?? {}), targetCurveName: 'RT' })

    const documentId = launchWorkflowDepthAlignNode(workflowId, depthAlignId)

    expect(documentId).toBeTruthy()
    expect(instanceConfig(documentId as string).reference).toMatchObject({ curveId: 'vsh1', curveName: 'VSH_ND', wellId: 'w1' })
    expect(instanceConfig(documentId as string).target).toMatchObject({ curveId: 'rt1', curveName: 'RT' })
    expect(state.getNode(workflowId, depthAlignId)?.status).toBe('done')
  })

  it('reports missing and invalid picks as node errors', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const depthAlignId = state.addNode(workflowId, 'plot_depth_align', { x: 0, y: 0 })

    expect(launchWorkflowDepthAlignNode(workflowId, depthAlignId)).toBeNull()
    expect(state.getNode(workflowId, depthAlignId)?.error).toBe('Pick a reference curve in the node properties first.')

    state.updateNodeConfig(workflowId, depthAlignId, { ...(state.getNode(workflowId, depthAlignId)?.config ?? {}), referenceCurveId: 'gr1', referenceCurveName: 'GR' })
    expect(launchWorkflowDepthAlignNode(workflowId, depthAlignId)).toBeNull()
    expect(state.getNode(workflowId, depthAlignId)?.error).toBe('Pick a target curve in the node properties first.')

    state.updateNodeConfig(workflowId, depthAlignId, { ...(state.getNode(workflowId, depthAlignId)?.config ?? {}), targetCurveId: 'gr1', targetCurveName: 'GR' })
    expect(launchWorkflowDepthAlignNode(workflowId, depthAlignId)).toBeNull()
    expect(state.getNode(workflowId, depthAlignId)?.error).toBe('Pick two different curves to align.')

    useProjectStore.setState({ wells: twoWellProjectWells() })
    state.updateNodeConfig(workflowId, depthAlignId, { ...(state.getNode(workflowId, depthAlignId)?.config ?? {}), targetCurveId: 'rt2', targetCurveName: 'RT' })
    expect(launchWorkflowDepthAlignNode(workflowId, depthAlignId)).toBeNull()
    expect(state.getNode(workflowId, depthAlignId)?.error).toBe('The reference and target curves must belong to the same well.')
    expect(state.getNode(workflowId, depthAlignId)?.status).toBe('error')
  })

  it('keeps anchors for the same pair and resets them when the target changes', () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const depthAlignId = state.addNode(workflowId, 'plot_depth_align', { x: 0, y: 0 })
    const node = state.getNode(workflowId, depthAlignId)
    state.updateNodeConfig(workflowId, depthAlignId, {
      ...(node?.config ?? {}),
      referenceCurveId: 'gr1', referenceCurveName: 'GR',
      targetCurveId: 'rt1', targetCurveName: 'RT',
    })

    const documentId = launchWorkflowDepthAlignNode(workflowId, depthAlignId) as string
    const current = instanceConfig(documentId)
    usePlotInstanceStore.getState().updateInstance(documentId, {
      config: {
        ...current,
        anchors: [{ id: 'a1', refDepth: 1000, tgtDepth: 1002 }],
        outputCurveName: 'GR_ALIGNED',
        outputDatasetName: 'Aligned Logs',
        onConflict: 'version',
      },
    })

    expect(launchWorkflowDepthAlignNode(workflowId, depthAlignId)).toBe(documentId)
    const kept = instanceConfig(documentId)
    expect(kept.anchors).toEqual([{ id: 'a1', refDepth: 1000, tgtDepth: 1002 }])
    expect(kept.outputCurveName).toBe('GR_ALIGNED')
    expect(kept.onConflict).toBe('version')

    state.updateNodeConfig(workflowId, depthAlignId, { ...(state.getNode(workflowId, depthAlignId)?.config ?? {}), targetCurveId: 'nphi1', targetCurveName: 'NPHI' })
    expect(launchWorkflowDepthAlignNode(workflowId, depthAlignId)).toBe(documentId)
    const reset = instanceConfig(documentId)
    expect(reset.anchors).toEqual([])
    expect(reset.outputCurveName).toBeNull()
    expect(reset.outputDatasetName).toBe('Aligned Logs')
    expect(reset.onConflict).toBe('version')
    expect(reset.target?.curveId).toBe('nphi1')
  })

  it('shows scope-style wells, datasets, and curve pickers', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection, requirement: requirements[0], requirements })
    const depthAlignId = state.addNode(workflowId, 'plot_depth_align', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: depthAlignId, targetPortId: 'scope' })
    state.updateNodeOutputs(workflowId, scopeId, { scope: scopeOutput() })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(DepthAlignScopePanel, { workflowId, nodeId: depthAlignId }))
      await Promise.resolve()
    })

    expect(host.textContent).toContain('Depth Alignment Scope')
    expect(host.textContent).toContain('Open Depth Alignment')
    expect(host.textContent).toContain('Datasets')
    expect(host.textContent).toContain('Wells')
    expect(host.textContent).toContain('Well 1')
    expect(host.textContent).toContain('Main')
    expect(host.textContent).toContain('Curves')
    expect(host.textContent).toContain('Reference curve')
    expect(host.textContent).toContain('Target curve (to align)')
    expect((host.querySelector('input[aria-label="Reference curve search"]') as HTMLInputElement).value).toBe('')
    expect((host.querySelector('input[aria-label="Target curve search"]') as HTMLInputElement).value).toBe('')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('picks curves from the search dropdown and launches the view from the button', async () => {
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const depthAlignId = state.addNode(workflowId, 'plot_depth_align', { x: 0, y: 0 })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(DepthAlignScopePanel, { workflowId, nodeId: depthAlignId }))
      await Promise.resolve()
    })

    const referenceInput = host.querySelector('input[aria-label="Reference curve search"]') as HTMLInputElement
    await act(async () => {
      referenceInput.focus()
    })
    const suggestion = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.startsWith('GR')) as HTMLButtonElement
    expect(suggestion).toBeTruthy()
    await act(async () => {
      suggestion.click()
    })
    expect(state.getNode(workflowId, depthAlignId)?.config.referenceCurveName).toBe('GR')
    expect(state.getNode(workflowId, depthAlignId)?.config.referenceCurveId).toBe('gr1')

    const targetInput = host.querySelector('input[aria-label="Target curve search"]') as HTMLInputElement
    await act(async () => {
      setInputValue(targetInput, 'RT')
      targetInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(state.getNode(workflowId, depthAlignId)?.config.targetCurveName).toBe('RT')

    const launch = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Open Depth Alignment') as HTMLButtonElement
    await act(async () => {
      launch.click()
      await Promise.resolve()
    })
    await waitFor(() => {
      expect(Object.values(usePlotInstanceStore.getState().instances).filter((item) => item.type === 'depth_align').length).toBe(1)
    })

    const instance = Object.values(usePlotInstanceStore.getState().instances).find((item) => item.type === 'depth_align')
    const config = instance?.config as DepthAlignConfig
    expect(config.reference).toMatchObject({ curveId: 'gr1', curveName: 'GR', wellId: 'w1', wellName: 'Well 1' })
    expect(config.target).toMatchObject({ curveId: 'rt1', curveName: 'RT' })
    expect(state.getNode(workflowId, depthAlignId)?.status).toBe('done')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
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

function twoWellProjectWells() {
  return [
    {
      well_id: 'w1',
      well_name: 'Well 1',
      datasets: [{
        id: 'd1',
        name: 'Main',
        dataset_type: 'raw',
        curves: [
          { curve_id: 'gr1', name: 'GR', curve_type: 'log', measurement: 'gamma_ray', standard_mnemonic: 'GR', point_count: 3 },
        ],
      }],
    },
    {
      well_id: 'w2',
      well_name: 'Well 2',
      datasets: [{
        id: 'd2',
        name: 'Main',
        dataset_type: 'raw',
        curves: [
          { curve_id: 'rt2', name: 'RT', curve_type: 'log', measurement: 'deep_resistivity', standard_mnemonic: 'RT', point_count: 3 },
        ],
      }],
    },
  ]
}

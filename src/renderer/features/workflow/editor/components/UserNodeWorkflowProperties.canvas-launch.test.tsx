// @vitest-environment jsdom
import './userNodeWorkflowPropertiesTestSupport'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userNodeFixture } from '../../../user-nodes/userNodeTestFixture'
import { createScopedNode, resetUserNodeWorkflowState, setScopeOutput } from './userNodeWorkflowPropertiesWorkflow'
import { mockCurveFetch, renderUserNodeProperties } from './userNodeWorkflowPropertiesRender'
import { resetUserNodeWorkflowPropertiesTestState, scopedRunCalls, scopedRunResult, seedUserNode } from './userNodeWorkflowPropertiesTestSupport'

const launchCalls: Array<Record<string, unknown>> = []
const histogramLaunchCalls: Array<Record<string, unknown>> = []
const crossplotLaunchCalls: Array<Record<string, unknown>> = []

vi.mock('../../../user-nodes/userNodeWellCanvas', () => ({
  launchUserNodeWellCanvas: async (request: Record<string, unknown>) => {
    launchCalls.push(request)
    return 'canvas-123'
  },
}))

vi.mock('../../../user-nodes/userNodeHistogram', () => ({
  launchUserNodeHistograms: async (request: Record<string, unknown>) => {
    histogramLaunchCalls.push(request)
    return ['histogram-123']
  },
}))

vi.mock('../../../user-nodes/userNodeCrossplot', () => ({
  launchUserNodeCrossplots: async (request: Record<string, unknown>) => {
    crossplotLaunchCalls.push(request)
    return 'crossplot-123'
  },
}))

describe('UserNodeWorkflowProperties well canvas launch', () => {
  afterEach(() => {
    launchCalls.length = 0
    histogramLaunchCalls.length = 0
    crossplotLaunchCalls.length = 0
    resetUserNodeWorkflowState()
    resetUserNodeWorkflowPropertiesTestState()
  })

  it('shows the well canvas checkbox and launches after run when enabled', async () => {
    const restoreFetch = mockCurveFetch({ curve_id: 'sp1', curve_name: 'SP', unit: 'mV', depth_from: 1000, depth_to: 1002, depth: [1000, 1001, 1002], value: [1, 2, 3], quality_flags: [0, 0, 0], point_count: 3, min_value: 1, max_value: 3, null_count: 0 })
    seedUserNode({
      ...userNodeFixture,
      id: 'sp_user',
      name: 'VShale from SP',
      inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }],
      outputs: [{ id: 'vsh', label: 'VSH_SP', type: 'Curve', unit: 'v/v' }],
    })
    scopedRunResult.value = {
      node_id: 'sp_user',
      status: 'done',
      outputs: { summary: { ok: true } },
      duration_ms: 8,
      validation_errors: [],
      persisted_outputs: [{ curve_id: 'vsh1', curve_name: 'VSH_SP', well_id: 'w1', dataset_id: 'd1', source_curve_id: 'sp1' }],
    }
    const { state, workflowId, scopeId, nodeId } = createScopedNode('user_node:sp_user')
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['SP'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement', value: 'sp', source: 'user_node_hint' }
    setScopeOutput(state, workflowId, scopeId, selection, requirement, [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'sp1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1000, 1002], zones: [] },
    ], [requirement])

    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:sp_user', flushCount: 2 })
    const labels = Array.from(host.querySelectorAll('label'))
    const canvasLabel = labels.find((item) => item.textContent?.includes('Well canvas'))
    const checkbox = canvasLabel?.querySelector('input[type="checkbox"]') as HTMLInputElement | null
    const runButton = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('Run module')) as HTMLButtonElement | undefined

    expect(Boolean(canvasLabel)).toBe(true)
    expect(checkbox?.checked).toBe(false)

    await act(async () => {
      checkbox?.click()
      await Promise.resolve()
    })

    expect(state.getNode(workflowId, nodeId)?.config.launchWellCanvas).toBe(true)

    await act(async () => {
      runButton?.click()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(scopedRunCalls.length).toBe(1)
    expect(launchCalls.length).toBe(1)
    expect(launchCalls[0]?.mode).toBe('scoped')
    expect(state.getNode(workflowId, nodeId)?.canvasId).toBe('canvas-123')

    await act(async () => {
      runButton?.click()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(launchCalls.length).toBe(2)
    expect(launchCalls[1]?.reuseCanvasId).toBe('canvas-123')

    unmount()
    restoreFetch()
  })

  it('shows the histogram checkbox for input-scoped numeric endpoints and launches after run when enabled', async () => {
    const restoreFetch = mockCurveFetch({ curve_id: 'sp1', curve_name: 'SP', unit: 'mV', depth_from: 1000, depth_to: 1002, depth: [1000, 1001, 1002], value: [1, 2, 3], quality_flags: [0, 0, 0], point_count: 3, min_value: 1, max_value: 3, null_count: 0 })
    seedUserNode({
      ...userNodeFixture,
      id: 'sp_user',
      name: 'VShale from SP',
      inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }],
      outputs: [{ id: 'vsh', label: 'VSH_SP', type: 'Curve', unit: 'v/v' }],
      params: [
        { id: 'sp_clean', label: 'SP clean zone', type: 'number', default: -56.76, options: [], scope: 'input:sp', endpoint: 'min' },
        { id: 'sp_shale', label: 'SP shale zone', type: 'number', default: -8.06, options: [], scope: 'input:sp', endpoint: 'max' },
      ],
    })
    scopedRunResult.value = {
      node_id: 'sp_user',
      status: 'done',
      outputs: { summary: { ok: true } },
      duration_ms: 8,
      validation_errors: [],
      persisted_outputs: [{ curve_id: 'vsh1', curve_name: 'VSH_SP', well_id: 'w1', dataset_id: 'd1', source_curve_id: 'sp1' }],
    }
    const { state, workflowId, scopeId, nodeId } = createScopedNode('user_node:sp_user')
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: ['SP'], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }
    const requirement = { axis: 'measurement', value: 'sp', source: 'user_node_hint' }
    setScopeOutput(state, workflowId, scopeId, selection, requirement, [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'sp1', curve_name: 'SP', measurement: 'sp', point_count: 3, depth_range_md: [1000, 1002], zones: [] },
    ], [requirement])

    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:sp_user', flushCount: 2 })
    const labels = Array.from(host.querySelectorAll('label'))
    const histogramLabel = labels.find((item) => item.textContent?.includes('Histogram'))
    const checkbox = histogramLabel?.querySelector('input[type="checkbox"]') as HTMLInputElement | null
    const runButton = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('Run module')) as HTMLButtonElement | undefined

    expect(Boolean(histogramLabel)).toBe(true)
    expect(checkbox?.checked).toBe(false)

    await act(async () => {
      checkbox?.click()
      await Promise.resolve()
    })

    expect(state.getNode(workflowId, nodeId)?.config.launchHistogram).toBe(true)

    await act(async () => {
      runButton?.click()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(scopedRunCalls.length).toBe(1)
    expect(histogramLaunchCalls.length).toBe(1)
    expect(histogramLaunchCalls[0]?.mode).toBe('scoped')
    expect((histogramLaunchCalls[0]?.node as { id?: string } | undefined)?.id).toBe('sp_user')
    expect(state.getNode(workflowId, nodeId)?.config.userNodeHistogramDocumentIds).toEqual(['histogram-123'])

    await act(async () => {
      runButton?.click()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(histogramLaunchCalls.length).toBe(2)
    expect(histogramLaunchCalls[1]?.reuseDocumentIds).toEqual(['histogram-123'])

    unmount()
    restoreFetch()
  })

  it('shows the crossplot checkbox for two input-scoped endpoint axes and launches after run when enabled', async () => {
    const restoreFetch = mockCurveFetch({ curve_id: 'gr1', curve_name: 'GR', unit: 'gAPI', depth_from: 1000, depth_to: 1002, depth: [1000, 1001, 1002], value: [1, 2, 3], quality_flags: [0, 0, 0], point_count: 3, min_value: 1, max_value: 3, null_count: 0 })
    seedUserNode({
      ...userNodeFixture,
      id: 'multi_user',
      name: 'Multi endpoint model',
      inputs: [
        { id: 'gr', label: 'GR', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['gamma_ray'], curve_names: [], dataset_types: [] } },
        { id: 'rhob', label: 'RHOB', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['bulk_density'], curve_names: [], dataset_types: [] } },
      ],
      outputs: [{ id: 'out', label: 'MODEL_OUT', type: 'Curve', unit: 'v/v' }],
      params: [
        { id: 'gr_clean', label: 'GR clean', type: 'number', default: 10, options: [], scope: 'input:gr', endpoint: 'min' },
        { id: 'gr_shale', label: 'GR shale', type: 'number', default: 150, options: [], scope: 'input:gr', endpoint: 'max' },
        { id: 'rhob_clean', label: 'RHOB clean', type: 'number', default: 2.65, options: [], scope: 'input:rhob', endpoint: 'min' },
        { id: 'rhob_shale', label: 'RHOB shale', type: 'number', default: 2.35, options: [], scope: 'input:rhob', endpoint: 'max' },
      ],
    })
    scopedRunResult.value = {
      node_id: 'multi_user',
      status: 'done',
      outputs: { summary: { ok: true } },
      duration_ms: 8,
      validation_errors: [],
      persisted_outputs: [{ curve_id: 'out1', curve_name: 'MODEL_OUT', well_id: 'w1', dataset_id: 'd1', source_curve_id: 'gr1' }],
    }
    const { state, workflowId, scopeId, nodeId } = createScopedNode('user_node:multi_user')
    const selection = { well_ids: ['w1'], dataset_name_filter: ['Main'], curve_name_filter: [], interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] } }
    const requirements = [
      { axis: 'measurement', value: 'gamma_ray', source: 'user_node_hint' },
      { axis: 'measurement', value: 'bulk_density', source: 'user_node_hint' },
    ]
    setScopeOutput(state, workflowId, scopeId, selection, requirements[0], [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'gr1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], zones: [] },
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'rhob1', curve_name: 'RHOB', measurement: 'bulk_density', point_count: 3, depth_range_md: [1000, 1002], zones: [] },
    ], requirements)

    const { host, unmount } = await renderUserNodeProperties({ workflowId, nodeId, type: 'user_node:multi_user', flushCount: 2 })
    const labels = Array.from(host.querySelectorAll('label'))
    const crossplotLabel = labels.find((item) => item.textContent?.includes('Crossplot'))
    const checkbox = crossplotLabel?.querySelector('input[type="checkbox"]') as HTMLInputElement | null
    const runButton = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('Run module')) as HTMLButtonElement | undefined

    expect(Boolean(crossplotLabel)).toBe(true)

    await act(async () => {
      checkbox?.click()
      await Promise.resolve()
    })

    expect(state.getNode(workflowId, nodeId)?.config.launchCrossplot).toBe(true)

    await act(async () => {
      runButton?.click()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(scopedRunCalls.length).toBe(1)
    expect(crossplotLaunchCalls.length).toBe(1)
    expect((crossplotLaunchCalls[0]?.node as { id?: string } | undefined)?.id).toBe('multi_user')
    expect(state.getNode(workflowId, nodeId)?.config.userNodeCrossplotDocumentId).toBe('crossplot-123')

    await act(async () => {
      runButton?.click()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(crossplotLaunchCalls.length).toBe(2)
    expect(crossplotLaunchCalls[1]?.reuseDocumentId).toBe('crossplot-123')

    unmount()
    restoreFetch()
  })
})

// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { runWorkflow } from './runWorkflow'
import { useCrossplotStore } from '../../crossplot/crossplotStore'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { defaultWorkspaceState } from '../../../stores/workspaceState'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { useWorkflowStore } from '../store'

describe('runWorkflow', () => {
  it('skips unsupported legacy nodes like review when building the run spec', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    useWorkflowStore.setState({
      workflows: (useWorkflowStore.getState().workflows ?? []).map((entry) => entry.id !== workflowId
        ? entry
        : {
            ...entry,
            nodes: [...entry.nodes, {
              id: 'legacy-review',
              type: 'review',
              position: { x: 2, y: 0 },
              widthPx: 360,
              config: {},
              executionMode: 'eager',
              status: 'idle',
              error: null,
              outputs: {},
              outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' },
              canvasState: 'none',
              canvasId: null,
              lastExecutedAt: null,
            }],
            edges: [...entry.edges, {
              id: 'edge-1',
              sourceNodeId: scopeId,
              sourcePortId: 'scope',
              targetNodeId: vshaleId,
              targetPortId: 'scope',
            }, {
              id: 'edge-2',
              sourceNodeId: vshaleId,
              sourcePortId: 'result',
              targetNodeId: 'legacy-review',
              targetPortId: 'result_curve',
            }],
          }),
    })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/workflow/run')) body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: vshaleId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(body).toContain('"type":"scope"')
      expect(body).toContain('"type":"vshale"')
      expect(body.includes('"type":"review"')).toBeFalsy()
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('normalizes legacy vshale defaults before sending the run spec', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' })
    const workflow = useWorkflowStore.getState().getWorkflow(workflowId)
    useWorkflowStore.setState({
      workflows: (useWorkflowStore.getState().workflows ?? []).map((entry) => entry.id !== workflowId || !workflow
        ? entry
        : {
            ...entry,
            nodes: entry.nodes.map((node) => node.id !== vshaleId
              ? node
              : {
                  ...node,
                  config: { method: 'linear' },
                  outputConfig: undefined as never,
                }),
          }),
    })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/workflow/run')) body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: vshaleId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(body).toContain('"curveName":"Vsh_GR"')
      expect(body).toContain('"writeEnabled":true')
      expect(body).toContain('"outputConfig":{"target":"parent","datasetName":"","suffix":"","onConflict":"overwrite"}')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('sends Machine Learning workflow nodes to the backend runner', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const pcaId = state.addNode(workflowId, 'ml_pca', { x: 1, y: 0 }, { featureMeasurements: 'gamma_ray, RHOB', nComponents: 2 })
    const clusterId = state.addNode(workflowId, 'ml_cluster_analysis', { x: 2, y: 0 }, { featureMeasurements: 'gamma_ray, RHOB', algorithm: 'kmeans', nClusters: 3 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: pcaId, targetPortId: 'scope' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: clusterId, targetPortId: 'scope' })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/workflow/run')) body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: pcaId, status: 'done', outputs: {} },
          { node_id: clusterId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(body).toContain('"type":"ml_pca"')
      expect(body).toContain('"type":"ml_cluster_analysis"')
      expect(body).toContain('"featureMeasurements":"gamma_ray, RHOB"')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('sends regressor Train and Predict nodes to the backend runner', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const trainId = state.addNode(workflowId, 'ml_train_regressor', { x: 1, y: 0 }, { targetMeasurement: 'DT', featureMeasurements: 'GRX, RHOB', blindWellIds: 'B-1' })
    const predictId = state.addNode(workflowId, 'ml_predict', { x: 2, y: 0 }, { featureMeasurements: 'GRX, RHOB' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: trainId, targetPortId: 'scope' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: predictId, targetPortId: 'scope' })
    state.addEdge(workflowId, { sourceNodeId: trainId, sourcePortId: 'model', targetNodeId: predictId, targetPortId: 'model' })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/workflow/run')) body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: trainId, status: 'done', outputs: {} },
          { node_id: predictId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId, trainId)
      expect(body).toContain('"type":"ml_train_regressor"')
      expect(body).toContain('"type":"ml_predict"')
      expect(body).toContain('"sourcePortId":"model"')
      expect(body).toContain('"targetMeasurement":"DT"')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('sends PHIT and physics-prior nodes to the backend runner and refreshes the browser on persisted curves', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const refreshProjectBrowser = vi.fn(async () => {})
    useProjectStore.setState({ wells: [], refreshProjectBrowser })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const phitId = state.addNode(workflowId, 'phit', { x: 1, y: 0 })
    const priorId = state.addNode(workflowId, 'physics_prior', { x: 2, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: phitId, targetPortId: 'scope' })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: priorId, targetPortId: 'scope' })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/workflow/run')) body = String(init?.body ?? '')
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: {} },
          { node_id: phitId, status: 'done', outputs: { result: { curve_id: 'phit1', curve_name: 'PHIT_DN', well_id: 'w1', dataset_id: 'd1' } } },
          { node_id: priorId, status: 'done', outputs: {} },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId)
      expect(body).toContain('"type":"phit"')
      expect(body).toContain('"type":"physics_prior"')
      expect(refreshProjectBrowser).toHaveBeenCalled()
      expect(state.getNode(workflowId, phitId)?.status).toBe('done')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('runs the upstream backend node and opens a renderer Crossplot node', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    useWorkspaceStore.setState(defaultWorkspaceState())
    usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
    useCrossplotStore.setState({ charts: [], activeChartId: null, crossplotData: new Map(), crossplotLoading: {}, crossplotError: {}, distributionStats: new Map() })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 }, { selection: scopeSelection(), requirement: scopeRequirements()[0], requirements: scopeRequirements() })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: crossplotId, targetPortId: 'scope' })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/workflow/run')) body = String(init?.body ?? '')
      if (String(input).includes('/crossplot/')) {
        return new Response(JSON.stringify(String(input).includes('/mineral-lines') ? { lines: [] } : { points: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: scopeId, status: 'done', outputs: { scope: scopeOutput() } },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId, crossplotId)
      expect(body).toContain(`"id":"${scopeId}"`)
      expect(body.includes(`"id":"${crossplotId}"`)).toBeFalsy()
      expect(useCrossplotStore.getState().charts[0]?.name).toBe('GR vs RT')
      expect(state.getNode(workflowId, crossplotId)?.status).toBe('done')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('runs both upstream branches before opening a renderer Crossplot node', async () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [], refreshProjectBrowser: async () => {} })
    useWorkspaceStore.setState(defaultWorkspaceState())
    usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
    useCrossplotStore.setState({ charts: [], activeChartId: null, crossplotData: new Map(), crossplotLoading: {}, crossplotError: {}, distributionStats: new Map() })
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const xId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const yId = state.addNode(workflowId, 'vshale', { x: 0, y: 120 })
    const crossplotId = state.addNode(workflowId, 'plot_crossplot', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: xId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'x' })
    state.addEdge(workflowId, { sourceNodeId: yId, sourcePortId: 'result', targetNodeId: crossplotId, targetPortId: 'y' })
    let body = ''
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/workflow/run')) body = String(init?.body ?? '')
      if (String(input).includes('/crossplot/')) {
        return new Response(JSON.stringify(String(input).includes('/mineral-lines') ? { lines: [] } : { points: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({
        status: 'done',
        nodes: [
          { node_id: xId, status: 'done', outputs: { result: curveOutput('vsh1', 'VSH_ND', 'vshale') } },
          { node_id: yId, status: 'done', outputs: { result: curveOutput('ild1', 'ILD', 'deep_resistivity') } },
        ],
      }), { status: 200 })
    }) as typeof fetch
    try {
      await runWorkflow(workflowId, crossplotId)
      expect(body).toContain(`"id":"${xId}"`)
      expect(body).toContain(`"id":"${yId}"`)
      expect(body.includes(`"id":"${crossplotId}"`)).toBeFalsy()
      expect(useCrossplotStore.getState().charts[0]?.name).toBe('VSH_ND vs ILD')
      expect(state.getNode(workflowId, crossplotId)?.status).toBe('done')
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

function scopeOutput() {
  return {
    contract_version: '1.1',
    node: 'scope',
    emitted_at: '2026-06-10T00:00:00.000Z',
    requirement: scopeRequirements()[0],
    requirements: scopeRequirements(),
    selection: scopeSelection(),
    readiness: { status: 'ready', blockers: [], warnings: [] },
    summary: 'ready',
    resolved: [
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'gr1', curve_name: 'GR', measurement: 'gamma_ray', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 0, zones: [] },
      { well_id: 'w1', well_name: 'Well 1', dataset_id: 'd1', dataset_name: 'Main', curve_id: 'rt1', curve_name: 'RT', measurement: 'deep_resistivity', point_count: 3, depth_range_md: [1000, 1002], requirement_index: 1, zones: [] },
    ],
  }
}

function scopeSelection() {
  return {
    well_ids: ['w1'],
    dataset_name_filter: ['Main'],
    curve_name_filter: [],
    interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
  }
}

function scopeRequirements() {
  return [
    { axis: 'measurement', value: 'gamma_ray', source: 'manual_override' },
    { axis: 'measurement', value: 'deep_resistivity', source: 'manual_override' },
  ]
}

function curveOutput(curveId: string, curveName: string, measurement: string) {
  return {
    curve_id: curveId,
    curve_name: curveName,
    measurement,
    well_id: 'w1',
    well_name: 'Well 1',
    dataset_id: 'd1',
    dataset_name: 'Main',
  }
}

import { afterEach, expect, it } from 'vitest'

import type { HistogramConfig } from '../histogram/types'
import { defaultWorkspaceState } from '../../stores/workspaceState'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useWorkflowStore } from '../workflow/store'
import { launchUserNodeHistograms, syncUserNodeHistogramEndpointParams } from './userNodeHistogram'

afterEach(() => {
  useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
  useWorkspaceStore.setState(defaultWorkspaceState())
})

it('syncs dragged histogram endpoint markers into the launching workflow node params', () => {
  const store = useWorkflowStore.getState()
  const workflowId = store.createWorkflow('Workflow')
  const nodeId = store.addNode(workflowId, 'user_node:sp_user', { x: 0, y: 0 }, {
    params: { method: 'linear' },
  })

  syncUserNodeHistogramEndpointParams({
    curve: null,
    datasets: [],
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
    userNodeEndpointMarkers: [{
      id: 'sp:clean',
      label: 'SP clean zone',
      paramId: 'sp_clean',
      sourceId: 'sp_clean_source',
      manualId: 'sp_clean_manual',
      value: -42.5,
      color: '#06B6D4',
    }],
    userNodeEndpointBinding: {
      mode: 'scoped',
      nodeId: 'sp_user',
      params: { method: 'linear' },
      inputs: {},
      scope: null,
      outputConfig: {},
      curveName: 'VSH_SP',
      writeEnabled: true,
      workflowId,
      workflowNodeId: nodeId,
      scopedRowKeys: ['well-1:zone-a'],
    },
  } satisfies HistogramConfig)

  const params = useWorkflowStore.getState().getNode(workflowId, nodeId)?.config.params as {
    endpoint_overrides: Record<string, Record<string, unknown>>
    [key: string]: unknown
  }
  expect(params.method).toBe('linear')
  expect(params.sp_clean).toBe(-42.5)
  expect(params.sp_clean_source).toBe('manual')
  expect(params.sp_clean_manual).toBe(-42.5)
  expect(params.endpoint_overrides['well-1:zone-a']).toEqual({
    sp_clean: -42.5,
    sp_clean_source: 'manual',
    sp_clean_manual: -42.5,
  })
})

it('syncs row-keyed histogram endpoint markers only into their table row', () => {
  const store = useWorkflowStore.getState()
  const workflowId = store.createWorkflow('Workflow')
  const nodeId = store.addNode(workflowId, 'user_node:sp_user', { x: 0, y: 0 }, {
    params: { method: 'linear' },
  })

  syncUserNodeHistogramEndpointParams({
    curve: null,
    datasets: [],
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
    userNodeEndpointMarkers: [{
      id: 'sp:well-2:clean',
      label: 'Well 2 / SP clean zone',
      paramId: 'sp_clean',
      sourceId: 'sp_clean_source',
      manualId: 'sp_clean_manual',
      value: -38,
      color: '#06B6D4',
      scopedRowKey: 'well-2:full',
    }],
    userNodeEndpointBinding: {
      mode: 'scoped',
      nodeId: 'sp_user',
      params: { method: 'linear' },
      inputs: {},
      scope: null,
      outputConfig: {},
      curveName: 'VSH_SP',
      writeEnabled: true,
      workflowId,
      workflowNodeId: nodeId,
      scopedRowKeys: ['well-1:full', 'well-2:full'],
    },
  } satisfies HistogramConfig)

  const params = useWorkflowStore.getState().getNode(workflowId, nodeId)?.config.params as {
    endpoint_overrides: Record<string, Record<string, unknown>>
    [key: string]: unknown
  }
  expect(params.endpoint_overrides['well-1:full']).toBe(undefined)
  expect(params.endpoint_overrides['well-2:full']).toEqual({
    sp_clean: -38,
    sp_clean_source: 'manual',
    sp_clean_manual: -38,
  })
})

it('launches histogram endpoint markers per table row', async () => {
  await launchUserNodeHistograms({
    mode: 'scoped',
    node: {
      id: 'sp_user',
      name: 'SP endpoint model',
      inputs: [{ id: 'sp', label: 'SP', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['sp'], curve_names: [], dataset_types: [] } }],
      outputs: [{ id: 'out', label: 'VSH_SP', type: 'Curve' }],
      params: [
        { id: 'sp_clean', label: 'SP CLEAN', type: 'number', default: -50, options: [], scope: 'input:sp' },
        { id: 'sp_shale', label: 'SP SHALE', type: 'number', default: -8, options: [], scope: 'input:sp' },
      ],
    },
    result: { node_id: 'sp_user', status: 'done', outputs: {}, duration_ms: 1, validation_errors: [], persisted_outputs: [] },
    params: {},
    scope: {
      resolved: [
        { well_id: 'well-1', well_name: 'Well 1', dataset_id: 'dataset-1', dataset_name: 'Main', curve_id: 'sp-1', curve_name: 'SP', measurement: 'sp', zones: [] },
        { well_id: 'well-2', well_name: 'Well 2', dataset_id: 'dataset-2', dataset_name: 'Main', curve_id: 'sp-2', curve_name: 'SP', measurement: 'sp', zones: [] },
      ],
    },
    workflowId: 'workflow-1',
    workflowNodeId: 'node-1',
  })

  const workspace = useWorkspaceStore.getState().workspaces[0]
  const layout = workspace.layout as {
    layout: { children: Array<{ children?: Array<{ config?: HistogramConfig }> }> }
  }
  const config = layout.layout.children[0]?.children?.[0]?.config
  expect(config?.userNodeEndpointMarkers?.length).toBe(4)
  expect(config?.userNodeEndpointMarkers?.map((marker) => marker.scopedRowKey)).toEqual([
    'well-1:full',
    'well-1:full',
    'well-2:full',
    'well-2:full',
  ])
})

import { afterEach, expect, it } from 'vitest'

import type { CrossplotConfig } from '../crossplot/types'
import { CROSSPLOT_STORE_DEFAULTS } from '../crossplot/crossplotStore.defaults'
import { defaultWorkspaceState } from '../../stores/workspaceState'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useWorkflowStore } from '../workflow/store'
import { launchUserNodeCrossplots, syncUserNodeCrossplotEndpointParams } from './userNodeCrossplot'

afterEach(() => {
  useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
  useWorkspaceStore.setState(defaultWorkspaceState())
})

it('syncs dragged crossplot endpoint points into workflow endpoint overrides', () => {
  const store = useWorkflowStore.getState()
  const workflowId = store.createWorkflow('Workflow')
  const nodeId = store.addNode(workflowId, 'user_node:multi', { x: 0, y: 0 }, {
    params: { method: 'linear' },
  })
  const chart: CrossplotConfig = {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Endpoint Crossplot'),
    userNodeEndpointLines: [{
      id: 'gr:rhob',
      label: 'GR / RHOB',
      color: '#06B6D4',
      points: [{
        id: 'gr_clean:rhob_clean',
        label: 'min',
        x: 12.5,
        y: 2.62,
        xHandle: { id: 'x:gr_clean', axis: 'x', inputId: 'gr', paramId: 'gr_clean', sourceId: 'gr_clean_source', manualId: 'gr_clean_manual', label: 'GR clean' },
        yHandle: { id: 'y:rhob_clean', axis: 'y', inputId: 'rhob', paramId: 'rhob_clean', sourceId: 'rhob_clean_source', manualId: 'rhob_clean_manual', label: 'RHOB clean' },
      }],
    }],
    userNodeEndpointBinding: {
      mode: 'scoped',
      nodeId: 'multi',
      params: { method: 'linear' },
      inputs: {},
      scope: null,
      outputConfig: {},
      curveName: 'MODEL_OUT',
      writeEnabled: true,
      workflowId,
      workflowNodeId: nodeId,
      scopedRowKeys: ['well-1:zone-a'],
    },
  }

  syncUserNodeCrossplotEndpointParams(chart)

  const params = useWorkflowStore.getState().getNode(workflowId, nodeId)?.config.params as {
    endpoint_overrides: Record<string, Record<string, unknown>>
    [key: string]: unknown
  }
  expect(params.gr_clean).toBe(12.5)
  expect(params.rhob_clean).toBe(2.62)
  expect(params.endpoint_overrides['well-1:zone-a']).toEqual({
    gr_clean: 12.5,
    gr_clean_source: 'manual',
    gr_clean_manual: 12.5,
    rhob_clean: 2.62,
    rhob_clean_source: 'manual',
    rhob_clean_manual: 2.62,
  })
})

it('launches endpoint crossplots with all matched endpoint pairs plotted', async () => {
  await launchUserNodeCrossplots({
    mode: 'scoped',
    node: {
      id: 'multi',
      name: 'Multi input endpoint model',
      inputs: [
        { id: 'nphi', label: 'NPHI', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['neutron_porosity'], curve_names: [], dataset_types: [] } },
        { id: 'rhob', label: 'RHOB', type: 'Curve', required: true, multiple: false, requirements: { measurements: ['bulk_density'], curve_names: [], dataset_types: [] } },
      ],
      outputs: [{ id: 'out', label: 'MODEL_OUT', type: 'Curve' }],
      params: [
        { id: 'nphi_matrix', label: 'NPHI MATRIX', type: 'number', default: 0.02, options: [], scope: 'input:nphi' },
        { id: 'nphi_fluid', label: 'NPHI FLUID', type: 'number', default: 1, options: [] },
        { id: 'nphi_shale', label: 'NPHI SHALE', type: 'number', default: 0.35, options: [], scope: 'input:nphi' },
        { id: 'rhob_matrix', label: 'RHOB MATRIX', type: 'number', default: 2.65, options: [], scope: 'input:rhob' },
        { id: 'rhob_fluid', label: 'RHOB FLUID', type: 'number', default: 1, options: [] },
        { id: 'rhob_shale', label: 'RHOB SHALE', type: 'number', default: 2.35, options: [], scope: 'input:rhob' },
      ],
    },
    result: { node_id: 'multi', status: 'done', outputs: {}, duration_ms: 1, validation_errors: [], persisted_outputs: [] },
    params: {},
    scope: {
      resolved: [
        { well_id: 'well-1', well_name: 'Well 1', dataset_id: 'dataset-1', dataset_name: 'Main', curve_id: 'nphi-1', curve_name: 'NPHI', measurement: 'neutron_porosity', zones: [] },
        { well_id: 'well-1', well_name: 'Well 1', dataset_id: 'dataset-1', dataset_name: 'Main', curve_id: 'rhob-1', curve_name: 'RHOB', measurement: 'bulk_density', zones: [] },
        { well_id: 'well-2', well_name: 'Well 2', dataset_id: 'dataset-2', dataset_name: 'Main', curve_id: 'nphi-2', curve_name: 'NPHI', measurement: 'neutron_porosity', zones: [] },
        { well_id: 'well-2', well_name: 'Well 2', dataset_id: 'dataset-2', dataset_name: 'Main', curve_id: 'rhob-2', curve_name: 'RHOB', measurement: 'bulk_density', zones: [] },
      ],
    },
    workflowId: 'workflow-1',
    workflowNodeId: 'node-1',
  })

  const workspace = useWorkspaceStore.getState().workspaces[0]
  const layout = workspace.layout as {
    layout: { children: Array<{ children?: Array<{ config?: { charts?: CrossplotConfig[] } }> }> }
  }
  const chart = layout.layout.children[0]?.children?.[0]?.config?.charts?.[0]
  expect(chart?.userNodeEndpointLines?.length).toBe(2)
  expect(chart?.userNodeEndpointLines?.map((line) => line.scopedRowKey)).toEqual(['well-1:full', 'well-2:full'])
  expect(chart?.userNodeEndpointLines?.[0]?.points.length).toBe(3)
  expect(chart?.userNodeEndpointLines?.[0]?.points.map((point) => point.id).join('|')).toContain('nphi_matrix:rhob_matrix')
  expect(chart?.userNodeEndpointLines?.[0]?.points.map((point) => point.id).join('|')).toContain('nphi_fluid:rhob_fluid')
  expect(chart?.userNodeEndpointLines?.[0]?.points.map((point) => point.id).join('|')).toContain('nphi_shale:rhob_shale')
})

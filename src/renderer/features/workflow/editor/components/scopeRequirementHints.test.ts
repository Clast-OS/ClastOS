import { describe, expect, it } from 'vitest'
import { downstreamRequirements } from './scopeRequirementHints'
import { PickettPlotNode } from '../nodes/pickett'
import { PrincipalComponentAnalysisNode } from '../nodes/machineLearning'
import type { UserNodeRecord } from '../../../user-nodes/types'
import type { WorkflowNodeRegistration } from '../nodes/types'
import type { WorkflowNode } from '../types'

describe('downstreamRequirements', () => {
  it('collects user-node curve requirements', () => {
    const result = downstreamRequirements(
      [{ id: 'e1', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'user', targetPortId: 'scope' }],
      [node('user', 'user_node:multi')],
      'scope',
      [record()],
      () => undefined,
    )
    expect(result).toEqual([
      { axis: 'measurement', value: 'gamma_ray', source: 'user_node_hint' },
      { axis: 'mnemonic', value: 'RHOB', source: 'user_node_hint' },
    ])
  })

  it('deduplicates built-in and user-node requirements', () => {
    const reg = { scopeHints: { requiredMeasurements: ['gamma_ray'] } } as WorkflowNodeRegistration
    const result = downstreamRequirements(
      [{ id: 'e1', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'vsh', targetPortId: 'scope' },
       { id: 'e2', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'user', targetPortId: 'scope' }],
      [node('vsh', 'vshale'), node('user', 'user_node:multi')],
      'scope',
      [record()],
      (type) => type === 'vshale' ? reg : undefined,
    )
    expect(result.map((item) => `${item.axis}:${item.value}`)).toEqual(['measurement:gamma_ray', 'mnemonic:RHOB'])
  })

  it('collects Pickett Plot resistivity and porosity requirements', () => {
    const result = downstreamRequirements(
      [{ id: 'e1', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'pickett', targetPortId: 'x' }],
      [node('pickett', 'plot_pickett')],
      'scope',
      [],
      (type) => type === 'plot_pickett' ? PickettPlotNode : undefined,
    )

    expect(result.map((item) => `${item.axis}:${item.value}`)).toEqual([
      'measurement:deep_resistivity',
      'measurement:neutron_porosity',
      'measurement:porosity',
      'measurement:effective_porosity',
    ])
  })

  it('collects customizable Machine Learning feature requirements', () => {
    const result = downstreamRequirements(
      [{ id: 'e1', sourceNodeId: 'scope', sourcePortId: 'scope', targetNodeId: 'pca', targetPortId: 'scope' }],
      [node('pca', 'ml_pca', { featureMeasurements: 'gamma_ray, RHOB, neutron_porosity' })],
      'scope',
      [],
      (type) => type === 'ml_pca' ? PrincipalComponentAnalysisNode : undefined,
    )

    expect(result).toEqual([
      { axis: 'measurement', value: 'gamma_ray', source: 'ml_hint' },
      { axis: 'mnemonic', value: 'RHOB', source: 'ml_hint' },
      { axis: 'measurement', value: 'neutron_porosity', source: 'ml_hint' },
    ])
  })
})

function record(): UserNodeRecord {
  return {
    id: 'multi', name: 'Multi', category: 'User', scope: 'global', version: '1.0.0',
    code_hash: null, python_entry: 'run', python_path: 'logic.py', contract_path: 'multi.node.json',
    inputs: [
      { id: 'gr', label: 'GR', type: 'Curve', required: true, multiple: false, requirements: { dataset_types: [], measurements: ['gamma_ray'], curve_names: [] } },
      { id: 'rhob', label: 'RHOB', type: 'Curve', required: true, multiple: false, requirements: { dataset_types: [], measurements: [], curve_names: ['RHOB'] } },
    ],
    outputs: [], params: [], methods: [], wiki_page_path: null, active: true, valid: true, errors: [],
    agent_execution_permission: 'run_with_approval', agent_visible: true,
  }
}

function node(id: string, type: string, config: Record<string, unknown> = {}): WorkflowNode {
  return {
    id, type, position: { x: 0, y: 0 }, widthPx: 360, config,
    executionMode: 'eager', status: 'idle', error: null, outputs: {},
    outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' },
    canvasState: 'none', canvasId: null, lastExecutedAt: null,
  }
}

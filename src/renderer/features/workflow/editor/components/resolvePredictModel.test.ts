import { describe, expect, it } from 'vitest'
import { resolvePredictModel } from './resolvePredictModel'
import type { Workflow, WorkflowNode } from '../types'

const model = {
  algorithm: 'extratrees',
  feature_names: ['gamma_ray'],
  target: 'DT',
  target_unit: 'us/ft',
  estimator: 'blob',
}

const workflow = (edges: Workflow['edges'], nodes: Workflow['nodes']): Workflow =>
  ({ nodes, edges }) as Workflow

const node = (id: string, type: string, outputs: Record<string, unknown> = {}): WorkflowNode => ({
  id,
  type,
  position: { x: 0, y: 0 },
  widthPx: 360,
  config: {},
  executionMode: 'eager',
  status: 'idle',
  error: null,
  outputs,
  outputConfig: { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' },
  canvasState: 'none',
  canvasId: null,
  lastExecutedAt: null,
})

describe('resolvePredictModel', () => {
  it('reports unconnected when no model edge feeds predict', () => {
    const result = resolvePredictModel(
      workflow([], [node('predict', 'ml_predict')]),
      'predict',
    )
    expect(result).toEqual({ connected: false, sourceNodeId: null, model: null, summary: null })
  })

  it('reads the model bundle from the upstream train outputs', () => {
    const summary = { rmse: 3.5, r2: 0.9 }
    const result = resolvePredictModel(
      workflow(
        [{ id: 'e1', sourceNodeId: 'train', sourcePortId: 'model', targetNodeId: 'predict', targetPortId: 'model' }],
        [node('train', 'ml_train_regressor', { model, summary }), node('predict', 'ml_predict')],
      ),
      'predict',
    )
    expect(result.connected).toBe(true)
    expect(result.sourceNodeId).toBe('train')
    expect(result.model).toEqual(model)
    expect(result.summary).toEqual(summary)
  })

  it('flags a connected edge whose train run produced no model yet', () => {
    const result = resolvePredictModel(
      workflow(
        [{ id: 'e1', sourceNodeId: 'train', sourcePortId: 'model', targetNodeId: 'predict', targetPortId: 'model' }],
        [node('train', 'ml_train_regressor'), node('predict', 'ml_predict')],
      ),
      'predict',
    )
    expect(result.connected).toBe(true)
    expect(result.model).toBeNull()
  })
})

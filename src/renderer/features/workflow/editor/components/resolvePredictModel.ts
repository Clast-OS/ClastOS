import type { Workflow } from '../types'

export interface PredictModelBundle {
  algorithm?: unknown
  feature_names?: unknown
  target?: unknown
  target_unit?: unknown
  metrics?: unknown
}

export interface PredictModel {
  connected: boolean
  sourceNodeId: string | null
  model: PredictModelBundle | null
  summary: Record<string, unknown> | null
}

export function resolvePredictModel(workflow: Workflow | undefined, nodeId: string): PredictModel {
  const empty: PredictModel = { connected: false, sourceNodeId: null, model: null, summary: null }
  if (!workflow) return empty
  const edge = workflow.edges.find((item) => item.targetNodeId === nodeId && item.targetPortId === 'model')
  if (!edge) return empty
  const source = workflow.nodes.find((item) => item.id === edge.sourceNodeId)
  if (!source) return empty
  const outputs = (source.outputs ?? {}) as Record<string, unknown>
  const model = (outputs.model ?? null) as PredictModelBundle | null
  const summary = (outputs.summary ?? null) as Record<string, unknown> | null
  if (!model || typeof model !== 'object') return { connected: true, sourceNodeId: source.id, model: null, summary }
  return { connected: true, sourceNodeId: source.id, model, summary }
}

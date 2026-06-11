import { refreshProjectBrowserAfterPersistedCurves } from '../../user-nodes/userNodeProjectRefresh'
import type { UserNodePersistedCurveOutput } from '../../user-nodes/types'

interface WorkflowRunNodeRecord { status: 'idle' | 'done' | 'error'; outputs: Record<string, unknown> }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isPersistedCurveOutput = (value: unknown): value is UserNodePersistedCurveOutput =>
  isObject(value)
  && typeof value.curve_id === 'string'
  && typeof value.curve_name === 'string'
  && typeof value.well_id === 'string'
  && typeof value.dataset_id === 'string'
const asCurve = (value: unknown) => isPersistedCurveOutput(value) ? [value] : []
const asCurves = (value: unknown) => Array.isArray(value) ? value.flatMap(asCurve) : asCurve(value)

function collectNodeOutputs(node: WorkflowRunNodeRecord) {
  if (node.status !== 'done') return []
  const result = node.outputs.result
  if (isObject(result) && Array.isArray(result.persisted_outputs)) return result.persisted_outputs.filter(isPersistedCurveOutput)
  return asCurves(result)
}

export function refreshProjectBrowserAfterWorkflowRun(nodes: WorkflowRunNodeRecord[]) {
  return refreshProjectBrowserAfterPersistedCurves(nodes.flatMap(collectNodeOutputs))
}

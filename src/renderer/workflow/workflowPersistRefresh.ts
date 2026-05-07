import { refreshProjectBrowserAfterPersistedCurves } from '../features/user-nodes/userNodeProjectRefresh'

interface WorkflowRunNodeRecord { status: 'idle' | 'done' | 'error'; outputs: Record<string, unknown> }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const asCurve = (value: unknown) => isObject(value) && typeof value.curve_id === 'string' && typeof value.well_id === 'string' ? [value] : []
const asCurves = (value: unknown) => Array.isArray(value) ? value.flatMap(asCurve) : asCurve(value)

function collectNodeOutputs(node: WorkflowRunNodeRecord) {
  if (node.status !== 'done') return []
  const result = node.outputs.result
  if (isObject(result) && Array.isArray(result.persisted_outputs)) return result.persisted_outputs.filter(isObject)
  return asCurves(result)
}

export function refreshProjectBrowserAfterWorkflowRun(nodes: WorkflowRunNodeRecord[]) {
  return refreshProjectBrowserAfterPersistedCurves(nodes.flatMap(collectNodeOutputs))
}

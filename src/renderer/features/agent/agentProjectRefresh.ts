import { useProjectStore } from '../../shared/stores/projectStore'
import { refreshProjectBrowserAfterPersistedCurves } from '../user-nodes/userNodeProjectRefresh'
import type { UserNodePersistedCurveOutput } from '../user-nodes/types'
import type { AgentEvent } from './types'

export function refreshProjectBrowserForToolEvent(event: AgentEvent): void {
  if (event.kind !== 'tool') return
  const { payload } = event
  if (payload.status !== 'completed') return
  if (payload.name === 'execute_sop_plan') {
    refreshAfterSop(payload.content)
    return
  }
  if (payload.name !== 'calculate_vshale') return
  if (hasProjectTreeWrite(payload.content)) void useProjectStore.getState().refreshProjectBrowser()
}

function hasProjectTreeWrite(content: unknown): boolean {
  if (typeof content !== 'string') return false
  try {
    const data = JSON.parse(content) as Record<string, unknown>
    const status = data.status
    const curvesCreated = data.curves_created
    return (
      (status === 'success' || status === 'partial_failure') &&
      typeof curvesCreated === 'number' &&
      curvesCreated > 0
    )
  } catch {
    return false
  }
}

function refreshAfterSop(content: unknown): void {
  if (typeof content !== 'string') return
  try {
    const data = JSON.parse(content) as Record<string, unknown>
    const outputs = data.persisted_outputs
    if (data.status !== 'done' || !Array.isArray(outputs)) return
    if (!outputs.some(isProjectCurveWrite)) return
    const richOutputs = outputs.filter(isPersistedCurveOutput)
    if (richOutputs.length > 0) {
      refreshProjectBrowserAfterPersistedCurves(richOutputs)
      return
    }
    void useProjectStore.getState().refreshProjectBrowser({ invalidateCanvas: false })
  } catch {
    return
  }
}

function isProjectCurveWrite(value: unknown): boolean {
  return typeof value === 'object'
    && value !== null
    && typeof (value as { curve_id?: unknown }).curve_id === 'string'
    && typeof (value as { well_id?: unknown }).well_id === 'string'
}

function isPersistedCurveOutput(value: unknown): value is UserNodePersistedCurveOutput {
  return typeof value === 'object'
    && value !== null
    && typeof (value as { curve_id?: unknown }).curve_id === 'string'
    && typeof (value as { curve_name?: unknown }).curve_name === 'string'
    && typeof (value as { well_id?: unknown }).well_id === 'string'
    && typeof (value as { dataset_id?: unknown }).dataset_id === 'string'
}

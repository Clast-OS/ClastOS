import { useProjectStore } from '../../shared/stores/projectStore'
import { refreshProjectBrowserAfterPersistedCurves } from '../user-nodes/userNodeProjectRefresh'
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
    refreshProjectBrowserAfterPersistedCurves(outputs.filter(isObject))
  } catch {
    return
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

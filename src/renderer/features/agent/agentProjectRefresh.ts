import { useProjectStore } from '../../shared/stores/projectStore'
import type { AgentEvent } from './types'

export function refreshProjectBrowserForToolEvent(event: AgentEvent): void {
  if (event.kind !== 'tool') return
  const { payload } = event
  if (payload.name !== 'calculate_vshale' || payload.status !== 'completed') return
  if (!hasProjectTreeWrite(payload.content)) return
  void useProjectStore.getState().refreshProjectBrowser()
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

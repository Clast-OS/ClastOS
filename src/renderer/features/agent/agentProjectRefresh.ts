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
  if (payload.name === 'commit_log' || payload.name === 'commit_import' || payload.name === 'load_files_from_folder') {
    refreshAfterCommit(payload.name, payload.content)
  }
}

function parseToolContent(content: unknown): Record<string, unknown> | null {
  try {
    const data = typeof content === 'string' ? JSON.parse(content) : content
    return typeof data === 'object' && data !== null ? data as Record<string, unknown> : null
  } catch {
    return null
  }
}

function refreshAfterCommit(toolName: string, content: unknown): void {
  const data = parseToolContent(content)
  if (!data) return
  if (data.status === 'failed' || data.status === 'rejected' || data.status === 'error') return
  if (toolName === 'load_files_from_folder') {
    // Dry runs only vault; refresh only when something actually committed.
    const results = data.results
    if (!Array.isArray(results) || !results.some((r) => (r as { status?: unknown }).status === 'committed')) return
  } else if (toolName === 'commit_log') {
    if (data.status !== 'complete') return
  } else if (!('dataset_id' in data)) {
    return
  }
  void useProjectStore.getState().refreshProjectBrowser({ invalidateCanvas: false })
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

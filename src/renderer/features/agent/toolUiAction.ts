import type { AgentEvent, AgentUiAction } from './types'

export function toolUiAction(event: AgentEvent): AgentUiAction | null {
  if (event.kind !== 'tool' || event.payload.status !== 'completed') return null
  const data = parseContent(event.payload.content)
  if (!data || data.ui_action !== true) return null
  const action = typeof data.action === 'string' ? data.action : ''
  const params = isObject(data.params) ? data.params : {}
  return action ? { action, params } : null
}

function parseContent(content: unknown): Record<string, unknown> | null {
  if (isObject(content)) return content
  if (typeof content !== 'string') return null
  try {
    const parsed = JSON.parse(content) as unknown
    return isObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

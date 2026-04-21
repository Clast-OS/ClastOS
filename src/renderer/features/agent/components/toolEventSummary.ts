import type { AgentEvent } from '../types'

const HIDDEN_OK_TOOLS = new Set(['get_app_context', 'get_workflow_manifest'])

export interface ToolEventRow {
  name: string
  status?: string
  summary: string
  count: number
  hidden: boolean
  hasDetail: boolean
  content: Record<string, unknown>
}

function tryParseContent(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function buildSummary(content: Record<string, unknown>): string {
  if (content.error) return `Error: ${String(content.error)}`
  if (content.status === 'rejected') return 'Rejected by user'
  if (content.status === 'dispatched') return `UI: ${String(content.action ?? '')}`
  if (Array.isArray(content.wells)) return `${content.wells.length} well(s)`
  if (Array.isArray(content.curves)) return `${content.curves.length} curve(s)`
  if (Array.isArray(content.datasets)) return `${content.datasets.length} dataset(s)`
  if (content.status === 'success') return 'Success'
  if (content.status === 'done') return 'Done'
  if (content.found === false) return 'Not found'
  return ''
}

function toRow(event: AgentEvent): ToolEventRow {
  const name = String(event.payload.name ?? '')
  const status = event.payload.status as string | undefined
  const content = tryParseContent(event.payload.content)
  return {
    name,
    status,
    summary: buildSummary(content),
    count: 1,
    hidden: status !== 'error' && status !== 'rejected' && HIDDEN_OK_TOOLS.has(name),
    hasDetail: Object.keys(content).length > 0,
    content,
  }
}

export function buildToolEventRows(events: AgentEvent[]) {
  let hiddenCount = 0
  const rows: ToolEventRow[] = []
  for (const event of events) {
    const row = toRow(event)
    hiddenCount += row.hidden ? 1 : 0
    const prev = rows[rows.length - 1]
    if (
      prev &&
      prev.name === row.name &&
      prev.status === row.status &&
      prev.summary === row.summary &&
      prev.hidden === row.hidden
    ) {
      prev.count += 1
      prev.content = row.content
      prev.hasDetail = prev.hasDetail || row.hasDetail
      continue
    }
    rows.push(row)
  }
  return { rows, hiddenCount }
}

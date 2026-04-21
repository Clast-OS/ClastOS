import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '../types'
import { buildToolEventRows } from './toolEventSummary'

function toolEvent(name: string, content: unknown, status = 'ok'): AgentEvent {
  return {
    kind: 'tool',
    at: 0,
    payload: { name, content, status },
  }
}

describe('buildToolEventRows', () => {
  it('hides low-signal background reads and groups repeated rows', () => {
    const events: AgentEvent[] = [
      toolEvent('get_app_context', '{}'),
      toolEvent('get_app_context', '{}'),
      toolEvent('scope_oracle', JSON.stringify({ wells: [{}, {}, {}] })),
      toolEvent('scope_oracle', JSON.stringify({ wells: [{}, {}, {}] })),
    ]
    const result = buildToolEventRows(events)
    expect(result.hiddenCount).toBe(2)
    expect(result.rows.length).toBe(2)
    expect(result.rows[0].name).toBe('get_app_context')
    expect(result.rows[0].count).toBe(2)
    expect(result.rows[0].hidden).toBe(true)
    expect(result.rows[1].name).toBe('scope_oracle')
    expect(result.rows[1].count).toBe(2)
    expect(result.rows[1].summary).toBe('3 well(s)')
  })

  it('never hides tool errors', () => {
    const result = buildToolEventRows([
      toolEvent('get_workflow_manifest', JSON.stringify({ error: 'boom' }), 'error'),
    ])
    expect(result.hiddenCount).toBe(0)
    expect(result.rows[0].hidden).toBe(false)
    expect(result.rows[0].summary).toContain('Error:')
  })
})

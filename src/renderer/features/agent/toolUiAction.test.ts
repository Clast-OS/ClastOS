import { describe, expect, it } from 'vitest'
import { toolUiAction } from './toolUiAction'
import type { AgentEvent } from './types'

const event = (content: unknown): AgentEvent => ({
  kind: 'tool',
  at: 1,
  payload: {
    name: 'create_zone_dataset',
    status: 'completed',
    content,
  },
})

describe('toolUiAction', () => {
  it('extracts sync actions embedded in completed tool JSON', () => {
    const action = toolUiAction(event(JSON.stringify({
      status: 'success',
      ui_action: true,
      action: 'sync_zone_dataset',
      params: { dataset_id: 'zone-1', well_id: 'well-1' },
    })))
    expect(action).toEqual({
      action: 'sync_zone_dataset',
      params: { dataset_id: 'zone-1', well_id: 'well-1' },
    })
  })

  it('ignores non-action tool results', () => {
    expect(toolUiAction(event('{"status":"success"}'))).toBe(null)
  })
})

import { describe, expect, it } from 'vitest'
import { approvalDetails, approvalSummary } from './approvalDisplay'
import type { AgentApproval } from './types'

const approval = (args: AgentApproval['arguments']): AgentApproval => ({
  approval_id: 'call-1',
  name: 'execute_sop_plan',
  kind: 'operator',
  arguments: args,
})

describe('approvalDisplay', () => {
  it('summarizes SOP approval arguments written as JSON text', () => {
    expect(approvalSummary(approval('{"command":"/VShale_for_CRAIGS","write_enabled":true}')))
      .toBe('Run /VShale_for_CRAIGS and persist outputs in the active project.')
  })

  it('keeps parsed request details available separately', () => {
    expect(approvalDetails(approval('{"command":"/VShale_for_CRAIGS"}')))
      .toEqual({ command: '/VShale_for_CRAIGS' })
  })
})

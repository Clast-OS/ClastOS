import { describe, expect, it } from 'vitest'
import { cleanAgentText } from './AgentMessageText'

describe('cleanAgentText', () => {
  it('removes markdown and latex noise while preserving structure', () => {
    const text = [
      '* **Visible Curves:** $\\text{RHOB}$ and $\\text{NPHI}$',
      '* **Depth Range:** $4608.558$ ft to $4658.666$ ft',
      '`add_curve_to_canvas` is ready.',
    ].join('\n')
    expect(cleanAgentText(text)).toBe([
      '• Visible Curves: RHOB and NPHI',
      '• Depth Range: 4608.558 ft to 4658.666 ft',
      'add_curve_to_canvas is ready.',
    ].join('\n'))
  })
})

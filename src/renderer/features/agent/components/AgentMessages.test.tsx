// @vitest-environment jsdom
import { render, waitFor } from '../../../test-utils'
import { useAgentAutoApproveStore } from '../agentAutoApproveStore'
import { AgentMessages } from './AgentMessages'
import { vi, afterEach, it, expect } from 'vitest'

Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  useAgentAutoApproveStore.setState({ agentAutoApprove: false })
})

it('approves pending actions when auto-approve is enabled', async () => {
  const onApprove = vi.fn()
  useAgentAutoApproveStore.setState({ agentAutoApprove: true })
  render(
    <AgentMessages
      messages={[]}
      toolEvents={[]}
      pendingApproval={{ approval_id: 'a1', name: 'add_curve_to_canvas', kind: 'write', arguments: '{}' }}
      busy={true}
      onApprove={onApprove}
      onReject={vi.fn()}
    />,
  )
  await waitFor(() => expect(onApprove).toHaveBeenCalledOnce())
})

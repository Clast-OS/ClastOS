import { useAgentAutoApproveStore } from '../agentAutoApproveStore'

export function AgentAutoApproveToggle() {
  const autoApprove = useAgentAutoApproveStore((s) => s.agentAutoApprove)
  const toggleAutoApprove = useAgentAutoApproveStore((s) => s.toggleAgentAutoApprove)
  return (
    <button
      onClick={toggleAutoApprove}
      title="Auto-approve agent actions for this session"
      className={`ml-2 rounded-[6px] border px-2 py-0.5 text-[11px] transition-colors ${
        autoApprove
          ? 'border-agent bg-agent/20 text-[#C4B5FD]'
          : 'border-borderColor text-text-muted hover:bg-elevated'
      }`}
    >
      Auto-approve {autoApprove ? 'On' : 'Off'}
    </button>
  )
}

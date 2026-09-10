import { approvalDetails, approvalSummary } from '../approvalDisplay'
import type { AgentApproval } from '../types'
import { AgentMessageText } from './AgentMessageText'

interface Props {
  approval: AgentApproval
  onApprove: () => void
  onReject: () => void
}

export function AgentApprovalCard({ approval, onApprove, onReject }: Props) {
  const isDestructive = approval.kind === 'destructive'
  const details = approvalDetails(approval)
  return (
    <div className={`rounded-[6px] border p-3 ${isDestructive ? 'border-red-800/60 bg-elevated' : 'border-agent/60 bg-elevated'}`}>
      <div className={`mb-1 text-[11px] uppercase tracking-wide ${isDestructive ? 'text-red-400' : 'text-[#A78BFA]'}`}>
        {isDestructive ? 'Destructive - Approval Required' : 'Write - Approval Required'}
      </div>
      <div className="mb-0.5 text-sm font-medium text-white">{humanLabel(approval.name)}</div>
      <div className="mb-2 text-xs text-text-secondary">
        <AgentMessageText content={approvalSummary(approval)} className="text-xs" />
      </div>
      {Object.keys(details).length > 0 && (
        <details className="mb-3 rounded bg-base p-2 text-xs text-text-primary">
          <summary className="cursor-pointer text-text-secondary">Request details</summary>
          <pre className="mt-2 max-h-28 overflow-auto">{JSON.stringify(details, null, 2)}</pre>
        </details>
      )}
      <div className="flex gap-2">
        <button
          onClick={onApprove}
          className={`flex-1 rounded-[6px] px-3 py-1.5 text-sm font-medium text-white ${isDestructive ? 'bg-red-700 hover:bg-red-600' : 'bg-agent hover:bg-[#6D28D9]'}`}
        >
          Approve
        </button>
        <button
          onClick={onReject}
          className="flex-1 rounded-[6px] border border-borderColor px-3 py-1.5 text-sm text-text-secondary hover:bg-elevated"
        >
          Reject
        </button>
      </div>
    </div>
  )
}

function humanLabel(value: string) {
  return value.replace(/_/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase())
}

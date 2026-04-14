interface Props {
  type: string
  activeWellId: string | null
  activeWellName: string | null
}

export function WorkflowNodeHints({ type, activeWellId, activeWellName }: Props) {
  if (type === 'scope' || !activeWellId) return null
  return <div className="rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-3 text-xs text-slate-400">
    Active context: <span className="text-slate-200">{activeWellName ?? activeWellId}</span>
  </div>
}

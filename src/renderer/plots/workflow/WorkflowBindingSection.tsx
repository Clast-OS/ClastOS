import type { WorkflowBindingMatch } from '../../workflow/resolveAutoBindings'

interface Props {
  bindings: Record<string, WorkflowBindingMatch>
  labels: Record<string, string>
  onApply: (portId: string) => void
}

export function WorkflowBindingSection({ bindings, labels, onApply }: Props) {
  const entries = Object.entries(bindings)
  if (entries.length === 0) return null

  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-widest text-slate-500">Auto Binding</p>
      {entries.map(([portId, match]) => (
        <div key={portId} className="rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-200">{labels[portId] ?? portId}</p>
              <p className="text-[11px] text-slate-500">{match.wellName} / {match.datasetName}</p>
            </div>
            <button type="button" onClick={() => onApply(portId)} className="rounded-[6px] bg-[#1E2530] px-2 py-1 text-[11px] text-slate-200">
              Use {match.curveName}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

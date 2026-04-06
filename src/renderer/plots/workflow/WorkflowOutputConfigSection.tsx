import type { OutputConfig } from '../../workflow/types'

interface Props {
  value: OutputConfig
  onChange: (config: OutputConfig) => void
}

export function WorkflowOutputConfigSection({ value, onChange }: Props) {
  const input = 'w-full rounded-[6px] border border-[#1E2530] bg-[#0F1117] px-2 py-1 text-xs text-slate-200'
  const update = (patch: Partial<OutputConfig>) => onChange({ ...value, ...patch })

  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-widest text-slate-500">Output Policy</p>
      <label className="space-y-1"><span className="text-xs text-slate-400">Target</span><select className={input} value={value.target} onChange={(event) => update({ target: event.target.value as OutputConfig['target'] })}><option value="parent">Parent</option><option value="new">New dataset</option></select></label>
      <label className="space-y-1"><span className="text-xs text-slate-400">Dataset name</span><input className={input} value={value.datasetName} onChange={(event) => update({ datasetName: event.target.value })} placeholder="Interpreted" /></label>
      <label className="space-y-1"><span className="text-xs text-slate-400">Suffix</span><input className={input} value={value.suffix} onChange={(event) => update({ suffix: event.target.value })} placeholder="_v1" /></label>
      <label className="space-y-1"><span className="text-xs text-slate-400">Conflict</span><select className={input} value={value.onConflict} onChange={(event) => update({ onConflict: event.target.value as OutputConfig['onConflict'] })}><option value="overwrite">Overwrite</option><option value="version">Version</option></select></label>
    </div>
  )
}

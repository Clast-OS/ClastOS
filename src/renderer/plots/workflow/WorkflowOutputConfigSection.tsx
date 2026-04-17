import type { OutputConfig } from '../../workflow/types'

interface Props {
  value: OutputConfig
  onChange: (config: OutputConfig) => void
  curveName?: string
  writeEnabled?: boolean
  datasetOptions?: string[]
  onChangeCurveName?: (value: string) => void
  onChangeWriteEnabled?: (value: boolean) => void
}

export function WorkflowOutputConfigSection({
  value,
  onChange,
  curveName,
  writeEnabled,
  datasetOptions = [],
  onChangeCurveName,
  onChangeWriteEnabled,
}: Props) {
  const input = 'w-full rounded-[6px] border border-[#1E2530] bg-[#0F1117] px-2 py-1 text-xs text-slate-200'
  const update = (patch: Partial<OutputConfig>) => onChange({ ...value, ...patch })
  const changeConflict = (next: OutputConfig['onConflict']) => {
    if (next === 'overwrite') return update({ onConflict: next, suffix: '' })
    update({ onConflict: next, suffix: value.suffix || '_v1' })
  }

  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-widest text-slate-500">Save Configuration</p>
      {typeof writeEnabled === 'boolean' && onChangeWriteEnabled && (
        <label className="flex items-center justify-between gap-3 rounded-[6px] border border-[#1E2530] bg-[#0F1117] px-3 py-2">
          <span className="text-xs text-slate-300">Save result to project</span>
          <input
            type="checkbox"
            checked={writeEnabled}
            onChange={(event) => onChangeWriteEnabled(event.target.checked)}
            className="h-4 w-4 rounded border-[#1E2530] bg-[#0D1117]"
          />
        </label>
      )}
      {typeof curveName === 'string' && onChangeCurveName && (
        <label className="space-y-1">
          <span className="text-xs text-slate-400">Curve name</span>
          <input
            className={input}
            value={curveName}
            onChange={(event) => onChangeCurveName(event.target.value)}
            placeholder="Vsh_GR"
          />
        </label>
      )}
      <label className="space-y-1">
        <span className="text-xs text-slate-400">Target dataset</span>
        <select
          className={input}
          value={value.target}
          onChange={(event) => update({ target: event.target.value as OutputConfig['target'] })}
        >
          <option value="parent">Parent dataset</option>
          <option value="existing">Existing dataset</option>
          <option value="new">New dataset</option>
        </select>
      </label>
      {value.target !== 'parent' && (
        <label className="space-y-1">
          <span className="text-xs text-slate-400">
            {value.target === 'existing' ? 'Existing dataset' : 'New dataset name'}
          </span>
          {value.target === 'existing' ? (
            <select
              className={input}
              value={value.datasetName}
              onChange={(event) => update({ datasetName: event.target.value })}
            >
              <option value="">Select dataset</option>
              {datasetOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <input
              className={input}
              value={value.datasetName}
              onChange={(event) => update({ datasetName: event.target.value })}
              placeholder="Workflow Outputs"
            />
          )}
        </label>
      )}
      <label className="space-y-1">
        <span className="text-xs text-slate-400">When curve name exists</span>
        <select
          className={input}
          value={value.onConflict}
          onChange={(event) => changeConflict(event.target.value as OutputConfig['onConflict'])}
        >
          <option value="overwrite">Overwrite existing curve</option>
          <option value="version">Save as another curve</option>
        </select>
      </label>
      {value.onConflict === 'version' && (
        <label className="space-y-1">
          <span className="text-xs text-slate-400">Suffix</span>
          <input
            className={input}
            value={value.suffix}
            onChange={(event) => update({ suffix: event.target.value })}
            placeholder="_v1"
          />
        </label>
      )}
    </div>
  )
}

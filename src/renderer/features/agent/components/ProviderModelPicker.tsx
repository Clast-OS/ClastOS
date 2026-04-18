import type { AgentModel } from '../types'

interface Props {
  disabled?: boolean
  loading: boolean
  models: AgentModel[]
  value: string
  onChange: (value: string) => void
  onLoad: () => void
}

export function ProviderModelPicker({ disabled, loading, models, value, onChange, onLoad }: Props) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input value={value} onChange={(event) => onChange(event.target.value)} placeholder="Model" className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none" />
        <button disabled={disabled || loading} onClick={onLoad} className="rounded-[6px] bg-[#1E2530] px-3 py-2 text-xs text-white disabled:opacity-50">{loading ? 'Loading...' : 'Load Models'}</button>
      </div>
      {models.length === 0 ? null : (
        <select value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] px-3 py-2 text-sm text-white outline-none">
          <option value="">Select discovered model</option>
          {models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
        </select>
      )}
    </div>
  )
}

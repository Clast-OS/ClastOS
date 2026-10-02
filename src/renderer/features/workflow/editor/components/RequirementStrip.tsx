import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { ScopeRequirement } from '../contracts/scopeV1'

interface Props {
  requirement: ScopeRequirement | null;
  requirements: ScopeRequirement[];
  onClear: () => void;
  onRestore: () => void;
  onAddRequirement: (requirement: ScopeRequirement) => void;
  onRemoveRequirement: (index: number) => void;
  isConnected: boolean;
}

type Axis = ScopeRequirement['axis']

export function RequirementStrip({ requirement, requirements, onClear, onRestore, onAddRequirement, onRemoveRequirement, isConnected }: Props) {
  const chips = requirements.length > 0 ? requirements : requirement ? [requirement] : []
  return (
    <div className="flex flex-col gap-2">
      {!isConnected && chips.length === 0 && (
        <div className="rounded border border-dashed border-slate-700 p-3 text-center">
          <p className="text-[10px] text-slate-500 italic">
            Connect a node to see what I need.
          </p>
        </div>
      )}
      {isConnected && chips.length === 0 && (
        <div className="flex items-center justify-between rounded bg-slate-800/50 p-2">
          <p className="text-[10px] text-slate-400 italic">No requirement set.</p>
          <button
            onClick={onRestore}
            className="text-[10px] text-blue-400 hover:underline"
          >
            Restore requirement
          </button>
        </div>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((item, index) => (
            <div key={`${item.axis}:${item.value.toLowerCase()}`} className="flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 border border-blue-500/20">
              <span className="text-[10px] font-medium text-blue-400">
                {item.value}
              </span>
              <span className="text-[8px] text-blue-400/60 uppercase tracking-tighter">
                {item.axis}
              </span>
              <span className="text-[8px] text-blue-400/40 border-l border-blue-400/20 pl-1 ml-1">
                from {sourceLabel(item.source)}
              </span>
              <button
                onClick={() => (chips.length === 1 ? onClear() : onRemoveRequirement(requirements.length > 0 ? index : 0))}
                aria-label={`Remove requirement ${item.value}`}
                className="ml-1 rounded-full p-0.5 hover:bg-blue-500/20 text-blue-400/60 hover:text-blue-400"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
      <RequirementAdder onAdd={onAddRequirement} />
    </div>
  );
}

function RequirementAdder({ onAdd }: { onAdd: (requirement: ScopeRequirement) => void }) {
  const [axis, setAxis] = useState<Axis>('measurement')
  const [value, setValue] = useState('')
  const submit = () => {
    const trimmed = value.trim()
    if (!trimmed) return
    onAdd({ axis, value: trimmed, source: 'manual_override' })
    setValue('')
  }
  return (
    <div className="flex items-center gap-1">
      <div className="flex overflow-hidden rounded-[6px] border border-slate-700" role="group" aria-label="Requirement axis">
        {(['measurement', 'mnemonic'] as Axis[]).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setAxis(option)}
            aria-pressed={axis === option}
            className={`px-2 py-1 text-[10px] ${axis === option ? 'bg-blue-500/20 text-blue-300' : 'text-slate-500 hover:text-slate-300'}`}
          >
            {option === 'measurement' ? 'Measurement' : 'Mnemonic'}
          </button>
        ))}
      </div>
      <input
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') submit()
        }}
        aria-label="New requirement value"
        placeholder="e.g. gamma_ray"
        className="min-w-0 flex-1 rounded-[6px] border border-slate-700 bg-transparent px-2 py-1 text-[11px] text-slate-200 outline-none placeholder:text-slate-600 focus:border-accentColor"
      />
      <button
        type="button"
        onClick={submit}
        disabled={!value.trim()}
        aria-label="Add requirement"
        className="flex items-center gap-1 rounded-[6px] border border-elevated px-2 py-1 text-[10px] text-slate-300 transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus size={10} />
        Add
      </button>
    </div>
  )
}

function sourceLabel(source: ScopeRequirement['source']) {
  if (source === 'vshale_hint') return 'Vshale';
  if (source === 'user_node_hint') return 'User node';
  return 'Manual';
}

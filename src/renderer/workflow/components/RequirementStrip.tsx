import { X } from 'lucide-react'
import type { ScopeRequirement } from '../contracts/scopeV1'

interface Props {
  requirement: ScopeRequirement | null;
  onClear: () => void;
  onRestore: () => void;
  isConnected: boolean;
}

export function RequirementStrip({ requirement, onClear, onRestore, isConnected }: Props) {
  if (!isConnected) {
    return (
      <div className="rounded border border-dashed border-slate-700 p-3 text-center">
        <p className="text-[10px] text-slate-500 italic">
          Connect a node to see what I need.
        </p>
      </div>
    );
  }

  if (!requirement) {
    return (
      <div className="flex items-center justify-between rounded bg-slate-800/50 p-2">
        <p className="text-[10px] text-slate-400 italic">No requirement set.</p>
        <button
          onClick={onRestore}
          className="text-[10px] text-blue-400 hover:underline"
        >
          Restore requirement
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 border border-blue-500/20">
        <span className="text-[10px] font-medium text-blue-400">
          {requirement.value}
        </span>
        <span className="text-[8px] text-blue-400/60 uppercase tracking-tighter">
          {requirement.axis}
        </span>
        <span className="text-[8px] text-blue-400/40 border-l border-blue-400/20 pl-1 ml-1">
          from {sourceLabel(requirement.source)}
        </span>
        <button
          onClick={onClear}
          className="ml-1 rounded-full p-0.5 hover:bg-blue-500/20 text-blue-400/60 hover:text-blue-400"
        >
          <X size={10} />
        </button>
      </div>
    </div>
  );
}

function sourceLabel(source: ScopeRequirement['source']) {
  if (source === 'vshale_hint') return 'Vshale';
  if (source === 'user_node_hint') return 'User node';
  return 'Manual';
}

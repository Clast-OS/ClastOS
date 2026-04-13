interface Props { canApply: boolean; canClear: boolean; onApply: () => void; onClear: () => void }

export function VshaleBulkButtons({ canApply, canClear, onApply, onClear }: Props) {
  return <div className="flex items-center gap-2">
    <button type="button" disabled={!canApply} onClick={onApply} className="rounded-[6px] border border-[#1E2530] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">Apply filtered</button>
    <button type="button" disabled={!canClear} onClick={onClear} className="rounded-[6px] border border-[#1E2530] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">Clear filtered</button>
  </div>
}

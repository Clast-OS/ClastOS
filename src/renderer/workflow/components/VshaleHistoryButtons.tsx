interface Props { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void }

export function VshaleHistoryButtons({ canUndo, canRedo, onUndo, onRedo }: Props) {
  return <div className="flex items-center gap-2">
    <button type="button" disabled={!canUndo} onClick={onUndo} className="rounded-[6px] border border-[#1E2530] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">Undo</button>
    <button type="button" disabled={!canRedo} onClick={onRedo} className="rounded-[6px] border border-[#1E2530] px-2 py-1 text-xs text-slate-300 disabled:opacity-40">Redo</button>
  </div>
}

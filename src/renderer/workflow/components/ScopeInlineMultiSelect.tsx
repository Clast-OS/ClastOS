import { useEffect, useMemo, useRef, useState } from 'react'
import { SCOPE_INPUT_CLS } from './scopeQueryTypes'
import { scopePickerSummary } from './scopePickerSummary'

interface Props { disabled?: boolean; emptyLabel: string; onSetSelected: (items: string[]) => void; options: string[]; selected: string[] }

export function ScopeInlineMultiSelect({ disabled, emptyLabel, onSetSelected, options, selected }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const close = (event: PointerEvent) => !ref.current?.contains(event.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  const filtered = useMemo(() => options.filter((item) => item.toLowerCase().includes(query.toLowerCase())), [options, query])
  const toggle = (item: string) => onSetSelected(selected.includes(item) ? selected.filter((value) => value !== item) : [...selected, item])
  return <div ref={ref} className="relative">
    <button type="button" disabled={disabled} className={`${SCOPE_INPUT_CLS} text-left disabled:cursor-not-allowed disabled:text-slate-500`} onClick={() => setOpen((value) => !value)}>{scopePickerSummary(selected, emptyLabel)}</button>
    {open && <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-2 shadow-xl">
      <input className={SCOPE_INPUT_CLS} placeholder="Type to filter" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="mt-2 flex gap-2 text-xs">
        <button type="button" className="text-slate-400" onMouseDown={(e) => e.preventDefault()} onClick={() => onSetSelected(filtered)}>All filtered</button>
        <button type="button" className="text-slate-400" onMouseDown={(e) => e.preventDefault()} onClick={() => onSetSelected([])}>Clear</button>
      </div>
      <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
        {filtered.map((item) => <button key={item} type="button" className={`block w-full rounded-[4px] px-2 py-1 text-left text-sm ${selected.includes(item) ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:bg-[#172033]'}`} onMouseDown={(e) => e.preventDefault()} onClick={() => toggle(item)}>{item}</button>)}
      </div>
    </div>}
  </div>
}

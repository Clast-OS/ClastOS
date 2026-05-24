import { Search } from 'lucide-react';
import { useState } from 'react';

import type { ResolveCurveMatch } from './CurveSearchSelect.types';
import { CurveSearchResults } from './CurveSearchResults';
import { useCurveSearch } from './useCurveSearch';

export function CurveSearchSelect(props: { datasetIds: string[]; onSelect: (match: ResolveCurveMatch) => void; placeholder: string; valueLabel?: string; wellIds: string[]; }) {
  const [open, setOpen] = useState(false);
  const { containerRef, grouped, loading, query, results, setQuery } = useCurveSearch(open, props.wellIds, props.datasetIds, () => setOpen(false));
  return <div className="relative" ref={containerRef}><div className="flex items-center gap-2 bg-base border border-borderColor rounded-[6px] px-3 py-2 cursor-pointer" onClick={() => { setOpen(true); setQuery(''); }}><Search size={14} className="text-text-muted" /><input className="flex-1 bg-transparent text-[12px] text-text-primary font-jetbrains outline-none cursor-text w-full placeholder-text-disabled" placeholder={props.placeholder} value={open ? query : props.valueLabel || ''} onChange={(event) => setQuery(event.target.value)} /></div>{open && <div className="absolute z-50 left-0 right-0 mt-1 bg-[#0F141B] border border-elevated rounded-[6px] max-h-[240px] overflow-y-auto shadow-2xl"><div className="sticky top-0 bg-[#0F141B] p-1 border-b border-elevated flex justify-end"><button onClick={(event) => { event.stopPropagation(); setOpen(false); }} className="text-xs text-slate-400 hover:text-white px-2 py-1">Close</button></div><CurveSearchResults close={() => setOpen(false)} grouped={grouped} loading={loading} onSelect={props.onSelect} results={results} /></div>}</div>;
}

import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Search } from 'lucide-react';
import { fetchBackendJson } from '../../../lib/backendClient';

export interface ResolveCurveMatch {
    well_id: string;
    well_name: string;
    curve_id: string;
    curve_name: string;
    curve_name_original?: string | null;
    unit: string;
    point_count: number;
    resolved_via: string;
    display_name: string;
    pwls_property?: string | null;
    quantity_type?: string | null;
}

interface CurveSearchSelectProps {
    wellIds: string[];
    valueLabel?: string;
    placeholder: string;
    onSelect: (match: ResolveCurveMatch) => void;
}

export const CurveSearchSelect: React.FC<CurveSearchSelectProps> = ({ wellIds, valueLabel, placeholder, onSelect }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<ResolveCurveMatch[]>([]);
    const [loading, setLoading] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    // Click outside to close
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        if (open) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [open]);

    useEffect(() => {
        if (!open || wellIds.length === 0) {
            setResults([]);
            return;
        }
        let active = true;
        setLoading(true);
        
        // Instant fetch for empty query, 200ms debounce for typing
        const delay = query.trim().length === 0 ? 50 : 200;
        
        const timeout = window.setTimeout(async () => {
            try {
                const response = await fetchBackendJson<{ matches: ResolveCurveMatch[] }>(
                    '/crossplot/resolve-curve',
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ well_ids: wellIds, term: query }),
                    },
                );
                if (active) setResults(response.matches || []);
            } catch (err) {
                if (active) setResults([]);
            } finally {
                if (active) setLoading(false);
            }
        }, delay);

        return () => {
            active = false;
            window.clearTimeout(timeout);
        };
    }, [query, open, wellIds]);

    const grouped = useMemo(() => {
        return results.reduce<Record<string, ResolveCurveMatch[]>>((acc, match) => {
            if (!acc[match.well_name]) acc[match.well_name] = [];
            acc[match.well_name].push(match);
            return acc;
        }, {});
    }, [results]);

    return (
        <div className="relative" ref={containerRef}>
            <div className="flex items-center gap-2 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-3 py-2 cursor-pointer" onClick={() => { setOpen(true); setQuery(''); }}>
                <Search size={14} className="text-[#64748B]" />
                <input
                    className="flex-1 bg-transparent text-[12px] text-[#E5E7EB] font-jetbrains outline-none cursor-text w-full placeholder-[#475569]"
                    placeholder={placeholder}
                    value={open ? query : valueLabel || ''}
                    onChange={(event) => setQuery(event.target.value)}
                />
            </div>
            {open && (
                <div className="absolute z-50 left-0 right-0 mt-1 bg-[#0F141B] border border-[#1E2530] rounded-[6px] max-h-[240px] overflow-y-auto shadow-2xl">
                    <div className="sticky top-0 bg-[#0F141B] p-1 border-b border-[#1E2530] flex justify-end">
                        <button onClick={(e) => { e.stopPropagation(); setOpen(false); }} className="text-xs text-slate-400 hover:text-white px-2 py-1">Close</button>
                    </div>
                    {loading && <div className="px-3 py-2 text-[11px] text-[#64748B] font-inter">Searching...</div>}
                    {!loading && results.length === 0 && <div className="px-3 py-2 text-[11px] text-[#64748B] font-inter">No matches</div>}
                    {Object.entries(grouped).map(([wellName, matches]) => (
                        <div key={wellName} className="border-t border-[#1E2530] first:border-t-0">
                            <div className="px-3 py-1 text-[10px] uppercase tracking-widest text-[#64748B] font-inter bg-[#161B22]">{wellName}</div>
                            {matches.map((match) => (
                                <button
                                    key={match.curve_id + match.well_id}
                                    onClick={() => {
                                        onSelect(match);
                                        setOpen(false);
                                    }}
                                    className="w-full px-3 py-2 flex items-center justify-between hover:bg-[#202835] text-left transition-colors"
                                >
                                    <div>
                                        <div className="text-[12px] text-[#E5E7EB] font-jetbrains">{match.curve_name}</div>
                                    </div>
                                    <div className="text-[10px] text-[#94A3B8] font-jetbrains border border-slate-700 rounded px-2 whitespace-nowrap overflow-hidden text-ellipsis max-w-[200px]">
                                        {match.display_name.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} {match.unit ? `(${match.unit})` : ''}
                                    </div>
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

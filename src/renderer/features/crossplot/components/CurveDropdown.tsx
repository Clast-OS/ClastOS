import { useState, useEffect, useRef } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { fetchBackendJson } from '../../../lib/backendClient';

interface CurveDropdownProps {
    wellIds: string[];
    value: string;
    label: string;
    onSelect: (curveName: string) => void;
}

export function CurveDropdown({ wellIds, value, label, onSelect }: CurveDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [curves, setCurves] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleToggle = async () => {
        const wasOpen = isOpen;
        setIsOpen(!wasOpen);

        if (!wasOpen && curves.length === 0 && wellIds.length > 0) {
            setIsLoading(true);
            try {
                const query = wellIds.map(id => `well_ids=${id}`).join('&');
                const data = await fetchBackendJson<{ curves: string[] }>(`/crossplot/available-curves?${query}`);
                setCurves(data.curves);
            } catch (error) {
                console.error('Failed to fetch curves', error);
            } finally {
                setIsLoading(false);
            }
        }
    };

    return (
        <div className="relative flex items-center gap-2" ref={containerRef}>
            <span className="text-xs text-slate-500 font-medium">{label}:</span>
            <button 
                onClick={handleToggle}
                className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 rounded text-slate-300 transition-colors cursor-pointer min-w-[60px] justify-between h-7"
            >
                <span className="truncate max-w-[80px]">{value || 'Select'}</span>
                {isLoading ? <Loader2 className="w-3 h-3 animate-spin opacity-50 shrink-0" /> : <ChevronDown className="w-3 h-3 opacity-50 shrink-0" />}
            </button>

            {isOpen && (
                <div className="absolute bottom-full mb-1 left-4 w-48 max-h-60 overflow-y-auto bg-[#13161E] border border-slate-700 rounded shadow-xl z-50 py-1 overflow-x-hidden custom-scrollbar">
                    {curves.length === 0 && !isLoading ? (
                        <div className="px-3 py-2 text-xs text-slate-500 italic">No curves available</div>
                    ) : (
                        curves.map((curve) => (
                            <button
                                key={curve}
                                onClick={() => {
                                    onSelect(curve);
                                    setIsOpen(false);
                                }}
                                className={`w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-slate-800 hover:text-white ${value === curve ? 'text-purple-400 font-bold bg-purple-900/10' : 'text-slate-300'}`}
                            >
                                {curve}
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}

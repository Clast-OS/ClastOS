import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { List } from 'react-window';
import debounce from 'lodash/debounce';

interface EPSGEntry {
    code: string;
    name: string;
    area: string;
    unit?: string;
    bbox?: number[];
}

const PINNED_CODES = [
    '4326', '4269', '4267', '23031', '23032', '25831', '25832', '27700',
    '26914', '26915', '32614', '32615', '32637', '32638', '32639', '32640',
    '32618', '32619', '32720', '32721', '32632', '32633', '32647', '32648',
    '32650', '32654', '32655'
];

interface EPSGDropdownProps {
    value: string;
    onChange: (code: string) => void;
    label?: string;
}

const EPSGDropdown: React.FC<EPSGDropdownProps> = ({ value, onChange, label }) => {
    const [inputValue, setInputValue] = useState('');
    const [search, setSearch] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [epsgData, setEpsgData] = useState<EPSGEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // FIX 3: Lazy load EPSG data
    useEffect(() => {
        import('epsg-index/all.json').then(module => {
            setEpsgData(Object.values(module.default) as EPSGEntry[]);
            setIsLoading(false);
        }).catch(err => {
            console.error('Failed to load EPSG data:', err);
            setIsLoading(false);
        });
    }, []);

    // FIX 1: Debounce search input
    const debouncedSearch = useRef(
        debounce((nextValue: string) => {
            setSearch(nextValue);
        }, 300)
    ).current;

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const nextValue = e.target.value;
        setInputValue(nextValue);
        debouncedSearch(nextValue);
    };

    const pinnedItems = useMemo(() => {
        if (epsgData.length === 0) return [];
        const dataMap = epsgData.reduce((acc, entry) => {
            acc[entry.code] = entry;
            return acc;
        }, {} as Record<string, EPSGEntry>);

        return PINNED_CODES.map(code => dataMap[code]).filter(Boolean);
    }, [epsgData]);

    // FIX 4: Filter and cap search results at 50
    const searchResults = useMemo(() => {
        if (!search || epsgData.length === 0) return [];

        const query = search.toLowerCase();
        const results: { entry: EPSGEntry; score: number }[] = [];

        epsgData.forEach((entry) => {
            let score = -1;
            const code = entry.code?.toLowerCase() ?? '';
            const name = entry.name?.toLowerCase() ?? '';
            const area = entry.area?.toLowerCase() ?? '';

            if (code === query) score = 3;
            else if (code.includes(query)) score = 2.5;
            else if (name.includes(query)) score = 2;
            else if (area.includes(query)) score = 1;

            if (score > 0) {
                results.push({ entry, score });
            }
        });

        return results
            .sort((a, b) => b.score - a.score)
            .slice(0, 50)
            .map(r => r.entry);
    }, [search, epsgData]);

    const displayValue = useMemo(() => {
        const code = value.replace('EPSG:', '');
        const entry = epsgData.find(e => e.code === code);
        return entry ? `EPSG:${entry.code} — ${entry.name}` : value;
    }, [value, epsgData]);

    const renderPinnedRow = useCallback(({ index, data }: { index: number; data: EPSGEntry[] }) => {
        const item = data[index];
        if (!item) return null;
        const isSelected = value === `EPSG:${item.code}`;

        return (
            <div
                key={item.code}
                onClick={() => {
                    onChange(`EPSG:${item.code}`);
                    setIsOpen(false);
                    setInputValue('');
                    setSearch('');
                }}
                className={`px-3 py-2 min-h-[48px] cursor-pointer flex flex-col transition-all border-b border-[#30363D]/30 
                    ${isSelected ? 'bg-[#1E2530] border-l-2 border-l-[#3B82F6]' : 'hover:bg-[#1E2530]'}`}
            >
                <div className="flex justify-between items-start">
                    <span className="font-inter font-medium text-[14px] text-[#F0F4F8] truncate mr-2 leading-tight">
                        {item.name}
                    </span>
                    <span className="font-jetbrains text-[12px] text-[#F0F4F8] bg-[#2D3748] px-1.5 py-0.5 rounded-[4px] flex-shrink-0 ml-2">
                        EPSG:{item.code}
                    </span>
                </div>
                <span className="text-[12px] text-[#94A3B8] font-inter font-normal truncate mt-1">{item.area}</span>
            </div>
        );
    }, [value, onChange]);

    // Row component for react-window 2.x
    const RowComponent = useCallback(({ index, style, ...data }: any) => {
        const item = (data as any)[index];
        if (!item) return null;
        const isSelected = value === `EPSG:${item.code}`;

        return (
            <div
                style={style}
                onClick={() => {
                    onChange(`EPSG:${item.code}`);
                    setIsOpen(false);
                    setInputValue('');
                    setSearch('');
                }}
                className={`px-3 py-2 cursor-pointer flex flex-col transition-all border-b border-[#30363D]/30 
                    ${isSelected ? 'bg-[#1E2530] border-l-2 border-l-[#3B82F6]' : 'hover:bg-[#1E2530]'}`}
            >
                <div className="flex justify-between items-start">
                    <span className="font-inter font-medium text-[14px] text-[#F0F4F8] truncate mr-2 leading-tight">
                        {item.name}
                    </span>
                    <span className="font-jetbrains text-[12px] text-[#F0F4F8] bg-[#2D3748] px-1.5 py-0.5 rounded-[4px] flex-shrink-0 ml-2">
                        EPSG:{item.code}
                    </span>
                </div>
                <span className="text-[12px] text-[#94A3B8] font-inter font-normal truncate mt-1">{item.area}</span>
            </div>
        );
    }, [value, onChange]);

    return (
        <div className="space-y-1.5 relative">
            {label && <label className="text-sm text-[#94A3B8] font-inter">{label}</label>}
            <div className="relative">
                <input
                    className="w-full bg-[#0D1117] border border-[#30363D] rounded-[6px] px-3 py-2 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors"
                    value={isOpen ? inputValue : displayValue}
                    onChange={handleInputChange}
                    onFocus={() => setIsOpen(true)}
                    placeholder={isLoading ? "Loading coordinate systems..." : "Search EPSG, Name, or Area..."}
                    disabled={isLoading}
                />

                {isOpen && (
                    <>
                        <div
                            className="fixed inset-0 z-10"
                            onClick={() => {
                                setIsOpen(false);
                                setInputValue('');
                                setSearch('');
                            }}
                        />
                        <div className="absolute top-full left-0 right-0 bg-[#1E2530] border border-[#30363D] rounded-md mt-1 overflow-hidden z-20 shadow-2xl animate-in fade-in slide-in-from-top-1 duration-200">
                            {isLoading ? (
                                <div className="px-3 py-4 text-center text-[#94A3B8] text-sm animate-pulse">
                                    Loading database...
                                </div>
                            ) : !search ? (
                                <div>
                                    <div className="px-3 py-1.5 text-[10px] font-bold text-[#3B82F6] uppercase tracking-wider bg-[#0D1117]/50 sticky top-0 z-10">
                                        Common in Oil & Gas
                                    </div>
                                    <div className="max-h-64 overflow-y-auto">
                                        {pinnedItems.map(item => renderPinnedRow({ index: 0, data: [item] }))}
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    {searchResults.length > 0 ? (
                                        <List
                                            style={{ height: Math.min(searchResults.length * 48, 320) }}
                                            rowCount={searchResults.length}
                                            rowHeight={48}
                                            rowComponent={RowComponent}
                                            rowProps={searchResults as any}
                                            className="custom-scrollbar"
                                        />
                                    ) : (
                                        <div className="px-3 py-4 text-center text-[#94A3B8] text-sm font-inter">
                                            No results found for "{search}"
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
            <p className="text-[10px] text-[#636E7B] font-inter">Can be changed in Project Settings</p>
        </div>
    );
};

export default EPSGDropdown;

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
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

export { PINNED_CODES };
export type { EPSGEntry };

export interface EPSGDropdownProps {
    value: string;
    onChange: (code: string) => void;
    label?: string;
}

export function useEpsgDropdownState() {
    const [inputValue, setInputValue] = useState('');
    const [search, setSearch] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [epsgData, setEpsgData] = useState<EPSGEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        import('epsg-index/all.json').then(module => {
            setEpsgData(Object.values(module.default) as EPSGEntry[]);
            setIsLoading(false);
        }).catch(() => setIsLoading(false));
    }, []);

    const debouncedSearch = useRef(
        debounce((v: string) => { setSearch(v); }, 300)
    ).current;

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputValue(e.target.value);
        debouncedSearch(e.target.value);
    };

    const pinnedItems = useMemo(() => {
        if (epsgData.length === 0) return [];
        const map = epsgData.reduce((a, e) => { a[e.code] = e; return a; }, {} as Record<string, EPSGEntry>);
        return PINNED_CODES.map(c => map[c]).filter(Boolean);
    }, [epsgData]);

    return { inputValue, search, isOpen, epsgData, isLoading, pinnedItems, setInputValue, setIsOpen, setSearch, handleInputChange };
}

export function useEpsgDropdownActions(onChange: (code: string) => void) {
    const handleSelect = useCallback((code: string) => {
        onChange(`EPSG:${code}`);
    }, [onChange]);

    const handleClose = useCallback((setIsOpen: (v: boolean) => void, setInputValue: (v: string) => void, setSearch: (v: string) => void) => {
        setIsOpen(false);
        setInputValue('');
        setSearch('');
    }, []);

    return { handleSelect, handleClose };
}

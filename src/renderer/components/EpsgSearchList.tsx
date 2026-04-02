import React, { useMemo } from 'react';
import { List } from 'react-window';

interface EPSGEntry {
    code: string;
    name: string;
    area: string;
    unit?: string;
    bbox?: number[];
}

interface EpsgSearchListProps {
    search: string;
    epsgData: EPSGEntry[];
    value: string;
    onChange: (code: string) => void;
    onClose: () => void;
}

const EpsgSearchList: React.FC<EpsgSearchListProps> = ({ search, epsgData, value, onChange, onClose }) => {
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
            if (score > 0) results.push({ entry, score });
        });
        return results.sort((a, b) => b.score - a.score).slice(0, 50).map(r => r.entry);
    }, [search, epsgData]);

    const RowComponent = React.useCallback(({ index, style, ...data }: any) => {
        const item = (data as any)[index];
        if (!item) return null;
        const isSelected = value === `EPSG:${item.code}`;
        return (
            <div
                style={style}
                onClick={() => { onChange(`EPSG:${item.code}`); onClose(); }}
                className={`px-3 py-2 cursor-pointer flex flex-col transition-all border-b border-[#30363D]/30 
                    ${isSelected ? 'bg-[#1E2530] border-l-2 border-l-[#3B82F6]' : 'hover:bg-[#1E2530]'}`}
            >
                <div className="flex justify-between items-start">
                    <span className="font-inter font-medium text-[14px] text-[#F0F4F8] truncate mr-2 leading-tight">{item.name}</span>
                    <span className="font-jetbrains text-[12px] text-[#F0F4F8] bg-[#2D3748] px-1.5 py-0.5 rounded-[4px] flex-shrink-0 ml-2">EPSG:{item.code}</span>
                </div>
                <span className="text-[12px] text-[#94A3B8] font-inter font-normal truncate mt-1">{item.area}</span>
            </div>
        );
    }, [value, onChange, onClose]);

    if (searchResults.length === 0) {
        return <div className="px-3 py-4 text-center text-[#94A3B8] text-sm font-inter">No results found for "{search}"</div>;
    }

    return (
        <List
            style={{ height: Math.min(searchResults.length * 48, 320) }}
            rowCount={searchResults.length}
            rowHeight={48}
            rowComponent={RowComponent}
            rowProps={searchResults as any}
            className="custom-scrollbar"
        />
    );
};

export default EpsgSearchList;

import React from 'react';

interface EPSGEntry {
    code: string;
    name: string;
    area: string;
    unit?: string;
    bbox?: number[];
}

interface EpsgRowProps {
    item: EPSGEntry;
    isSelected: boolean;
    onSelect: (code: string) => void;
}

const EpsgRow: React.FC<EpsgRowProps> = ({ item, isSelected, onSelect }) => (
    <div
        onClick={() => onSelect(item.code)}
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

export default EpsgRow;

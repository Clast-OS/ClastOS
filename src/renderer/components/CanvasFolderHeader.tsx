import React from 'react';
import { Folder, ChevronDown, ChevronRight } from 'lucide-react';

interface CanvasFolderHeaderProps {
    isExpanded: boolean;
    onToggle: () => void;
}

export const CanvasFolderHeader: React.FC<CanvasFolderHeaderProps> = ({ isExpanded, onToggle }) => (
    <div
        onClick={onToggle}
        className="flex items-center h-[26px] select-none cursor-pointer transition-colors hover:bg-[#161B22]"
        style={{ paddingLeft: '16px', paddingRight: '8px' }}
    >
        <div className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">
            {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </div>
        <Folder size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
        <span className="text-[11px] text-[#94A3B8] font-inter truncate">Canvases</span>
    </div>
);

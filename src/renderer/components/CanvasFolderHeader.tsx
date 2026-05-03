import React from 'react';
import { Folder, ChevronDown, ChevronRight } from 'lucide-react';

interface CanvasFolderHeaderProps {
    isExpanded: boolean;
    onToggle: () => void;
}

export const CanvasFolderHeader: React.FC<CanvasFolderHeaderProps> = ({ isExpanded, onToggle }) => (
    <div
        onClick={onToggle}
        className="flex items-center h-[26px] select-none cursor-pointer transition-colors hover:bg-surface"
        style={{ paddingLeft: '16px', paddingRight: '8px' }}
    >
        <div className="mr-1 text-text-disabled hover:text-text-secondary cursor-pointer">
            {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </div>
        <Folder size={12} className="text-text-muted mr-2 flex-shrink-0" />
        <span className="text-[11px] text-text-secondary font-inter truncate">Canvases</span>
    </div>
);

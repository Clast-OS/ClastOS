import React from 'react';

interface FormationTopRowProps {
    depth: number;
    value: string;
    projectUnit: string;
    isSelected: boolean;
    onSelect: () => void;
    onContextMenu: (e: React.MouseEvent) => void;
}

export const FormationTopRow: React.FC<FormationTopRowProps> = ({ depth, value, projectUnit, isSelected, onSelect, onContextMenu }) => (
    <div
        onClick={onSelect}
        onContextMenu={onContextMenu}
        className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${isSelected ? 'bg-elevated' : 'hover:bg-surface'}`}
        style={{ paddingLeft: '60px', paddingRight: '8px' }}
    >
        {isSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-accentColor" />}
        <span className="font-jetbrains text-[11px] text-text-secondary">{value}</span>
        <span className="font-jetbrains text-[10px] text-text-muted ml-2">{depth.toFixed(1)} {projectUnit}</span>
    </div>
);

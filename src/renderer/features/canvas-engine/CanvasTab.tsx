import React from 'react';
import type { CanvasDocument } from './models';

interface CanvasTabProps {
    canvas: CanvasDocument;
    index: number;
    isActive: boolean;
    isEditing: boolean;
    draftName: string;
    saveStatus: 'saving' | 'saved' | null;
    onSelect: () => void;
    onDoubleClick: () => void;
    onDraftChange: (name: string) => void;
    onBlur: () => void;
    onDraftKeyDown: (event: React.KeyboardEvent) => void;
    onDragStart: (event: React.DragEvent) => void;
    onDrop: (event: React.DragEvent) => void;
    onDelete: () => void;
    onContextMenu: (event: React.MouseEvent) => void;
}

const CanvasTab: React.FC<CanvasTabProps> = ({
    canvas, isActive, isEditing, draftName, saveStatus, onSelect, onDoubleClick, onDraftChange, onBlur, onDraftKeyDown, onDragStart, onDrop, onDelete, onContextMenu,
}) => (
    <div draggable onDragStart={onDragStart} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} onContextMenu={onContextMenu} className={`flex items-center gap-2 px-3 py-1.5 rounded-[6px] border whitespace-nowrap ${isActive ? 'bg-elevated border-accentColor' : 'bg-surface border-borderColor'}`}>
        <button type="button" onClick={onSelect} onDoubleClick={onDoubleClick} className="text-sm text-white font-inter">
            {isEditing ? (
                <input autoFocus value={draftName} onChange={(event) => onDraftChange(event.target.value)} onBlur={onBlur} onKeyDown={onDraftKeyDown} className="bg-base border border-borderColor rounded-[6px] px-2 py-1 text-sm text-white font-inter" />
            ) : <span>{canvas.name}</span>}
        </button>
        {saveStatus === 'saved' && <span className="text-[10px] text-success font-jetbrains">Saved</span>}
        {saveStatus === 'saving' && <span className="text-[10px] text-text-muted font-jetbrains">Saving</span>}
        <button type="button" onClick={onDelete} className="text-text-secondary hover:text-white text-sm">x</button>
    </div>
);

export default CanvasTab;

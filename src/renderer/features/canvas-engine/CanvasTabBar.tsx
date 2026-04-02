import React, { useEffect, useRef, useState } from 'react';
import type { CanvasDocument } from './models';
import type { CanvasLayoutTemplateId } from './layoutTemplates';
import CanvasTab from './CanvasTab';
import CanvasTabContextMenu from './CanvasTabContextMenu';

interface CanvasTabBarProps {
    canvases: CanvasDocument[];
    activeCanvasId: string | null;
    saveStatusByCanvasId: Record<string, 'saving' | 'saved' | null>;
    onCreateCanvas: (templateId: CanvasLayoutTemplateId) => void;
    onSelectCanvas: (canvasId: string) => void;
    onRenameCanvas: (canvasId: string, name: string) => void;
    onDeleteCanvas: (canvasId: string) => void;
    onReorderCanvases: (sourceIndex: number, targetIndex: number) => void;
    onSaveCanvas: (canvasId: string) => void;
}

const CanvasTabBar: React.FC<CanvasTabBarProps> = ({ canvases, activeCanvasId, saveStatusByCanvasId, onCreateCanvas, onSelectCanvas, onRenameCanvas, onDeleteCanvas, onReorderCanvases, onSaveCanvas }) => {
    const [editingCanvasId, setEditingCanvasId] = useState<string | null>(null);
    const [draftName, setDraftName] = useState('');
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; canvasId: string } | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleOutsideClick = (event: MouseEvent) => {
            if (!menuRef.current) return;
            if (!menuRef.current.contains(event.target as Node)) setContextMenu(null);
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const commitRename = () => {
        if (!editingCanvasId) return;
        const nextName = draftName.trim();
        if (nextName) onRenameCanvas(editingCanvasId, nextName);
        setEditingCanvasId(null);
        setDraftName('');
    };

    return (
        <div className="flex items-center gap-2 px-4 py-2 bg-[#0D1117] border-b border-[#1E2530] overflow-x-auto">
            <button type="button" onClick={() => onCreateCanvas('empty' as CanvasLayoutTemplateId)} className="px-3 py-1.5 text-sm font-medium text-white bg-[#161B22] border border-[#2D3748] rounded-[6px] hover:border-[#3B82F6] transition-colors whitespace-nowrap">+ New Canvas</button>
            {canvases.map((canvas, index) => (
                <CanvasTab key={canvas.canvasId} canvas={canvas} index={index} isActive={activeCanvasId === canvas.canvasId} isEditing={editingCanvasId === canvas.canvasId} draftName={draftName} saveStatus={saveStatusByCanvasId[canvas.canvasId]} onSelect={() => onSelectCanvas(canvas.canvasId)} onDoubleClick={() => { setEditingCanvasId(canvas.canvasId); setDraftName(canvas.name); }} onDraftChange={setDraftName} onBlur={commitRename} onDraftKeyDown={(event: React.KeyboardEvent) => { if (event.key === 'Enter') commitRename(); }} onDragStart={(event: React.DragEvent) => event.dataTransfer.setData('text/plain', index.toString())} onDrop={(event: React.DragEvent) => { const sourceIndex = Number.parseInt(event.dataTransfer.getData('text/plain'), 10); if (!Number.isNaN(sourceIndex)) onReorderCanvases(sourceIndex, index); }} onDelete={() => onDeleteCanvas(canvas.canvasId)} onContextMenu={(event: React.MouseEvent) => { event.preventDefault(); setContextMenu({ x: event.clientX, y: event.clientY, canvasId: canvas.canvasId }); }} />
            ))}
            {contextMenu && <CanvasTabContextMenu menuRef={menuRef} x={contextMenu.x} y={contextMenu.y} onSave={() => { onSaveCanvas(contextMenu.canvasId); setContextMenu(null); }} onClose={() => setContextMenu(null)} />}
        </div>
    );
};

export default CanvasTabBar;

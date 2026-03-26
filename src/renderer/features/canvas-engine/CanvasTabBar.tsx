import React, { useEffect, useRef, useState } from 'react';
import { Save } from 'lucide-react';
import type { CanvasDocument } from './models';
import type { CanvasLayoutTemplateId } from './layoutTemplates';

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

const CanvasTabBar: React.FC<CanvasTabBarProps> = ({
    canvases,
    activeCanvasId,
    saveStatusByCanvasId,
    onCreateCanvas,
    onSelectCanvas,
    onRenameCanvas,
    onDeleteCanvas,
    onReorderCanvases,
    onSaveCanvas,
}) => {
    const [editingCanvasId, setEditingCanvasId] = useState<string | null>(null);
    const [draftName, setDraftName] = useState('');
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; canvasId: string } | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleOutsideClick = (event: MouseEvent) => {
            if (!menuRef.current) {
                return;
            }

            if (!menuRef.current.contains(event.target as Node)) {
                setContextMenu(null);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const commitRename = () => {
        if (!editingCanvasId) {
            return;
        }

        const nextName = draftName.trim();
        if (nextName) {
            onRenameCanvas(editingCanvasId, nextName);
        }
        setEditingCanvasId(null);
        setDraftName('');
    };

    return (
        <div className="flex items-center gap-2 px-4 py-2 bg-[#0D1117] border-b border-[#1E2530] overflow-x-auto">
            <button
                type="button"
                onClick={() => onCreateCanvas('empty' as CanvasLayoutTemplateId)}
                className="px-3 py-1.5 text-sm font-medium text-white bg-[#161B22] border border-[#2D3748] rounded-[6px] hover:border-[#3B82F6] transition-colors whitespace-nowrap"
            >
                + New Canvas
            </button>
            {canvases.map((canvas, index) => (
                <div
                    key={canvas.canvasId}
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData('text/plain', index.toString())}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                        const sourceIndex = Number.parseInt(event.dataTransfer.getData('text/plain'), 10);
                        if (!Number.isNaN(sourceIndex)) {
                            onReorderCanvases(sourceIndex, index);
                        }
                    }}
                    onContextMenu={(event) => {
                        event.preventDefault();
                        setContextMenu({ x: event.clientX, y: event.clientY, canvasId: canvas.canvasId });
                    }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-[6px] border whitespace-nowrap ${activeCanvasId === canvas.canvasId ? 'bg-[#1E2530] border-[#3B82F6]' : 'bg-[#161B22] border-[#2D3748]'}`}
                >
                    <button
                        type="button"
                        onClick={() => onSelectCanvas(canvas.canvasId)}
                        onDoubleClick={() => {
                            setEditingCanvasId(canvas.canvasId);
                            setDraftName(canvas.name);
                        }}
                        className="text-sm text-white font-inter"
                    >
                        {editingCanvasId === canvas.canvasId ? (
                            <input
                                autoFocus
                                value={draftName}
                                onChange={(event) => setDraftName(event.target.value)}
                                onBlur={commitRename}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        commitRename();
                                    }
                                }}
                                className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-2 py-1 text-sm text-white font-inter"
                            />
                        ) : (
                            <span>{canvas.name}</span>
                        )}
                    </button>
                    {saveStatusByCanvasId[canvas.canvasId] === 'saved' && (
                        <span className="text-[10px] text-[#10B981] font-jetbrains">Saved</span>
                    )}
                    {saveStatusByCanvasId[canvas.canvasId] === 'saving' && (
                        <span className="text-[10px] text-[#64748B] font-jetbrains">Saving</span>
                    )}
                    <button
                        type="button"
                        onClick={() => onDeleteCanvas(canvas.canvasId)}
                        className="text-[#94A3B8] hover:text-white text-sm"
                    >
                        x
                    </button>
                </div>
            ))}
            {contextMenu && (
                <div
                    ref={menuRef}
                    className="fixed z-[140] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 flex flex-col gap-1"
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    onClick={(event) => event.stopPropagation()}
                >
                    <button
                        type="button"
                        title="Save canvas"
                        onClick={() => {
                            onSaveCanvas(contextMenu.canvasId);
                            setContextMenu(null);
                        }}
                        className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"
                    >
                        <Save size={16} />
                    </button>
                </div>
            )}
        </div>
    );
};

export default CanvasTabBar;

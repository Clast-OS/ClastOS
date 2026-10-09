import React from 'react';
import { ChevronDown, ChevronRight, Folder, Layers } from 'lucide-react';
import type { AppView } from '../../../shared/stores/appStore';

interface CanvasItem { canvasId: string; name: string; }

interface Props {
    wellId: string;
    wellName: string;
    canvases: CanvasItem[];
    expandedNodes: Record<string, boolean>;
    selectedNode: string | null;
    onToggleById: (id: string) => void;
    onNodeClick: (id: string) => void;
    onSetActiveWell: (wellId: string, wellName: string) => void;
    onSetActiveCanvas: (canvasId: string) => void;
    onOpenCanvas: (canvasId: string, canvasName: string) => void;
    onSetCurrentView: (view: AppView) => void;
    onContextMenu: (e: React.MouseEvent, type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top', node: CanvasItem, nodeId: string) => void;
    onCanvasDragStart: (e: React.DragEvent<HTMLDivElement>, canvas: CanvasItem) => void;
}

const CanvasFolder: React.FC<Props> = ({ wellId, wellName, canvases, expandedNodes, selectedNode, onToggleById, onNodeClick, onSetActiveWell, onSetActiveCanvas, onOpenCanvas, onSetCurrentView, onContextMenu, onCanvasDragStart }) => {
    const folderId = `canvas-folder-${wellId}`;
    const isExpanded = expandedNodes[folderId];
    if (canvases.length === 0) return null;
    return (
        <div>
            <div onClick={() => onToggleById(folderId)} className="flex items-center h-[26px] select-none cursor-pointer transition-colors hover:bg-surface" style={{ paddingLeft: '16px', paddingRight: '8px' }}>
                <div className="mr-1 text-text-disabled hover:text-text-secondary cursor-pointer">{isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}</div>
                <Folder size={12} className="text-text-muted mr-2 flex-shrink-0" />
                <span className="text-[11px] text-text-secondary font-inter truncate">Canvases</span>
            </div>
            {isExpanded && canvases.map((canvas) => {
                const nodeId = `canvas-${canvas.canvasId}`;
                const isSelected = selectedNode === nodeId;
                return (
                    <div key={nodeId} draggable onDragStart={(e) => onCanvasDragStart(e, canvas)} onClick={() => { onNodeClick(nodeId); onSetActiveWell(wellId, wellName); onSetActiveCanvas(canvas.canvasId); onOpenCanvas(canvas.canvasId, canvas.name); onSetCurrentView('wellCanvas'); }} onContextMenu={(e) => onContextMenu(e, 'canvas', canvas, nodeId)} className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${isSelected ? 'bg-elevated' : 'hover:bg-surface'}`} style={{ paddingLeft: '40px', paddingRight: '8px' }}>
                        {isSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-accentColor" />}
                        <Layers size={12} className="text-text-muted mr-2 flex-shrink-0" />
                        <span className="text-[11px] text-[#C9D1D9] font-inter truncate">{canvas.name}</span>
                    </div>
                );
            })}
        </div>
    );
};

export default React.memo(CanvasFolder);

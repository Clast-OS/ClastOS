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
    onSetCurrentView: (view: AppView) => void;
    onContextMenu: (e: React.MouseEvent, type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top', node: CanvasItem, nodeId: string) => void;
    onCanvasDragStart: (e: React.DragEvent<HTMLDivElement>, canvas: CanvasItem) => void;
}

const CanvasFolder: React.FC<Props> = ({ wellId, wellName, canvases, expandedNodes, selectedNode, onToggleById, onNodeClick, onSetActiveWell, onSetActiveCanvas, onSetCurrentView, onContextMenu, onCanvasDragStart }) => {
    const folderId = `canvas-folder-${wellId}`;
    const isExpanded = expandedNodes[folderId];
    if (canvases.length === 0) return null;
    return (
        <div>
            <div onClick={() => onToggleById(folderId)} className="flex items-center h-[26px] select-none cursor-pointer transition-colors hover:bg-[#161B22]" style={{ paddingLeft: '16px', paddingRight: '8px' }}>
                <div className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">{isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}</div>
                <Folder size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
                <span className="text-[11px] text-[#94A3B8] font-inter truncate">Canvases</span>
            </div>
            {isExpanded && canvases.map((canvas) => {
                const nodeId = `canvas-${canvas.canvasId}`;
                const isSelected = selectedNode === nodeId;
                return (
                    <div key={nodeId} draggable onDragStart={(e) => onCanvasDragStart(e, canvas)} onClick={() => { onNodeClick(nodeId); onSetActiveWell(wellId, wellName); onSetActiveCanvas(canvas.canvasId); onSetCurrentView('wellCanvas'); }} onContextMenu={(e) => onContextMenu(e, 'canvas', canvas, nodeId)} className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`} style={{ paddingLeft: '40px', paddingRight: '8px' }}>
                        {isSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-[#3B82F6]" />}
                        <Layers size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
                        <span className="text-[11px] text-[#C9D1D9] font-inter truncate">{canvas.name}</span>
                    </div>
                );
            })}
        </div>
    );
};

export default React.memo(CanvasFolder);

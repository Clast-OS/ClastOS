import React from 'react';
import { Layers } from 'lucide-react';
import type { CanvasDocument } from '../features/canvas-engine/models';

interface CanvasListProps {
    wellId: string;
    canvases: CanvasDocument[];
    selectedNode: string | null;
    onNodeClick: (nodeId: string) => void;
    onWellSelect: (wellId: string) => void;
    onCanvasSelect: (canvasId: string) => void;
    onViewChange: (view: string) => void;
    onContextMenu: (e: React.MouseEvent, type: string, node: any, nodeId: string) => void;
}

export const CanvasList: React.FC<CanvasListProps> = ({
    wellId, canvases, selectedNode, onNodeClick, onWellSelect, onCanvasSelect, onViewChange, onContextMenu
}) => (
    <>
        {canvases.map((canvas) => {
            const nodeId = `canvas-${canvas.canvasId}`;
            const isSelected = selectedNode === nodeId;
            return (
                <div
                    key={nodeId}
                    onClick={() => {
                        onNodeClick(nodeId);
                        onWellSelect(wellId);
                        onCanvasSelect(canvas.canvasId);
                        onViewChange('wellCanvas');
                    }}
                    onContextMenu={(e) => onContextMenu(e, 'canvas', canvas, nodeId)}
                    className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
                    style={{ paddingLeft: '40px', paddingRight: '8px' }}
                >
                    {isSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-[#3B82F6]" />}
                    <Layers size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
                    <span className="text-[11px] text-[#C9D1D9] font-inter truncate">{canvas.name}</span>
                </div>
            );
        })}
    </>
);

import React from 'react';
import { Folder, Layers, ChevronDown, ChevronRight } from 'lucide-react';
import type { Well } from '../features/project-browser/types';
import type { CanvasDocument } from '../features/canvas-engine/models';

interface CanvasFolderProps {
  well: Well;
  canvases: CanvasDocument[];
  expandedNodes: Record<string, boolean>;
  selectedNode: string | null;
  onToggleNode: (id: string) => void;
  onNodeClick: (nodeId: string) => void;
  onWellSelect: (wellId: string) => void;
  onCanvasSelect: (canvasId: string) => void;
  onViewChange: (view: string) => void;
  onContextMenu: (e: React.MouseEvent, type: string, node: any, nodeId: string) => void;
}

const canvasesForWell = (wellId: string, canvases: CanvasDocument[]) =>
  canvases.filter((canvas) =>
    canvas.panels?.some((panel: any) =>
      panel.tracks?.some((track: any) =>
        track.curves?.some((curve: any) => curve.wellId === wellId)
      )
    )
  );

export const CanvasFolder: React.FC<CanvasFolderProps> = ({
  well,
  canvases,
  expandedNodes,
  selectedNode,
  onToggleNode,
  onNodeClick,
  onWellSelect,
  onCanvasSelect,
  onViewChange,
  onContextMenu,
}) => {
  const canvasFolderId = `canvas-folder-${well.well_id}`;
  const isExpanded = expandedNodes[canvasFolderId];
  const items = canvasesForWell(well.well_id, canvases);

  if (items.length === 0) {
    return null;
  }

  return (
    <div key={canvasFolderId}>
      <div
        onClick={() => onToggleNode(canvasFolderId)}
        className="flex items-center h-[26px] select-none cursor-pointer transition-colors hover:bg-[#161B22]"
        style={{ paddingLeft: '16px', paddingRight: '8px' }}
      >
        <div className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">
          {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </div>
        <Folder size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
        <span className="text-[11px] text-[#94A3B8] font-inter truncate">Canvases</span>
      </div>
      {isExpanded &&
        items.map((canvas) => {
          const nodeId = `canvas-${canvas.canvasId}`;
          const isSelected = selectedNode === nodeId;
          return (
            <div
              key={nodeId}
              onClick={() => {
                onNodeClick(nodeId);
                onWellSelect(well.well_id);
                onCanvasSelect(canvas.canvasId);
                onViewChange('wellCanvas');
              }}
              onContextMenu={(e) => onContextMenu(e, 'canvas', canvas, nodeId)}
              className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${
                isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'
              }`}
              style={{ paddingLeft: '40px', paddingRight: '8px' }}
            >
              {isSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-[#3B82F6]" />}
              <Layers size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
              <span className="text-[11px] text-[#C9D1D9] font-inter truncate">
                {canvas.name}
              </span>
            </div>
          );
        })}
    </div>
  );
};

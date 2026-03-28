import React from 'react';
import { Droplet, ChevronDown, ChevronRight } from 'lucide-react';
import type { Well } from '../features/project-browser/types';
import type { CanvasDocument } from '../features/canvas-engine/models';
import { CanvasFolder } from './CanvasFolder';

interface WellNodeProps {
  well: Well;
  isSelected: boolean;
  isExpanded: boolean;
  selectedNode: string | null;
  expandedNodes: Record<string, boolean>;
  canvases: CanvasDocument[];
  onToggleNode: (id: string, e: React.MouseEvent) => void;
  onInspect: (well: Well, nodeId: string) => void;
  onOpen: (wellId: string, wellName: string) => void;
  onContextMenu: (e: React.MouseEvent, type: string, node: any, nodeId: string) => void;
  onDragStart: (event: React.DragEvent<HTMLDivElement>, well: Well) => void;
  onWellSelect: (wellId: string) => void;
  onCanvasSelect: (canvasId: string) => void;
  onViewChange: (view: string) => void;
  onCanvasToggle: (id: string) => void;
  onCanvasClick: (nodeId: string) => void;
  onCanvasContextMenu: (e: React.MouseEvent, type: string, node: any, nodeId: string) => void;
  renderDataset: (dataset: any, well: Well) => React.ReactNode;
}

export const WellNode: React.FC<WellNodeProps> = ({
  well,
  isSelected,
  isExpanded,
  selectedNode,
  expandedNodes,
  canvases,
  onToggleNode,
  onInspect,
  onOpen,
  onContextMenu,
  onDragStart,
  onWellSelect,
  onCanvasSelect,
  onViewChange,
  onCanvasToggle,
  onCanvasClick,
  onCanvasContextMenu,
  renderDataset,
}) => {
  const id = `well-${well.well_id}`;

  return (
    <div key={id}>
      <div
        draggable
        onDragStart={(event) => onDragStart(event, well)}
        onClick={() => onInspect(well, id)}
        onDoubleClick={() => onOpen(well.well_id, well.well_name)}
        onContextMenu={(e) => onContextMenu(e, 'well', well, id)}
        className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${
          isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'
        }`}
        style={{ paddingLeft: '4px', paddingRight: '8px' }}
      >
        {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-[#3B82F6]" />}
        <div
          onClick={(e) => onToggleNode(id, e)}
          className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer"
        >
          {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </div>
        <Droplet size={14} className="text-[#3B82F6] mr-2 flex-shrink-0" />
        <span className="text-[12px] text-[#F0F4F8] font-inter font-medium truncate">
          {well.well_name}
        </span>
      </div>
      {isExpanded && (
        <CanvasFolder
          well={well}
          canvases={canvases}
          expandedNodes={expandedNodes}
          selectedNode={selectedNode}
          onToggleNode={onCanvasToggle}
          onNodeClick={onCanvasClick}
          onWellSelect={onWellSelect}
          onCanvasSelect={onCanvasSelect}
          onViewChange={onViewChange}
          onContextMenu={onCanvasContextMenu}
        />
      )}
      {isExpanded && well.datasets.map((dataset) => renderDataset(dataset, well))}
    </div>
  );
};

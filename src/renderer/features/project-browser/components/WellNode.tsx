// INVARIANT: Must be a module-level component (not defined inside another component).
// Inner function components break native drag—see CurveNode.tsx for details.
import React from 'react';
import { ChevronDown, ChevronRight, Droplet, PanelTopOpen } from 'lucide-react';
import type { Curve, Dataset, Well } from '../types';
import type { AppView } from '../../../shared/stores/appStore';
import DatasetNode from './DatasetNode';
import CanvasFolder from './CanvasFolder';
import CoverageNode from './CoverageNode';

interface FormationTopNode {
    depth: number;
    value: string;
    curveId: string;
}

type ContextMenuNode = Curve | FormationTopNode;

interface CanvasItem { canvasId: string; name: string; }

interface Props {
    well: Well;
    canvases: CanvasItem[];
    selectedNode: string | null;
    expandedNodes: Record<string, boolean>;
    formationTops: Record<string, { depth: number; value: string }[]>;
    projectUnit: string;
    onToggleNode: (id: string, e: React.MouseEvent) => void;
    onToggleNodeById: (id: string) => void;
    onNodeClick: (id: string) => void;
    onWellDragStart: (e: React.DragEvent<HTMLDivElement>, well: Well) => void;
    onWellInspect: (well: Well, nodeId: string) => void;
    onOpenWell: (wellId: string, wellName: string) => void;
    onContextMenu: (e: React.MouseEvent, type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top' | 'zone', node: Well | Dataset | ContextMenuNode | CanvasItem | { name: string; id: string; datasetId: string; top_md: number | null; base_md: number | null }, nodeId: string) => void;
    onDatasetDragStart: (e: React.DragEvent<HTMLDivElement>, well: Well, dataset: Dataset) => void;
    onDatasetInspect: (dataset: Dataset, well: Well, nodeId: string) => void;
    onCurveDragStart: (e: React.DragEvent<HTMLDivElement>, well: Well, curve: Curve) => void;
    onCurveInspect: (curve: Curve, dataset: Dataset, well: Well, nodeId: string) => void;
    onCanvasDragStart: (e: React.DragEvent<HTMLDivElement>, canvas: CanvasItem) => void;
    onSelectNode: (id: string) => void;
    fetchFormationTops: (wellId: string, curveId: string) => void;
    onSetActiveWell: (wellId: string, wellName: string) => void;
    onOpenCoverage: (wellId: string, wellName: string) => void;
    onSetActiveCanvas: (canvasId: string) => void;
    onOpenCanvas: (canvasId: string, canvasName: string) => void;
    onSetCurrentView: (view: AppView) => void;
}

const WellNode: React.FC<Props> = ({ well, canvases, selectedNode, expandedNodes, formationTops, projectUnit, onToggleNode, onToggleNodeById, onNodeClick, onWellDragStart, onWellInspect, onOpenWell, onContextMenu, onDatasetDragStart, onDatasetInspect, onCurveDragStart, onCurveInspect, onCanvasDragStart, onSelectNode, fetchFormationTops, onSetActiveWell, onSetActiveCanvas, onOpenCanvas, onSetCurrentView, onOpenCoverage }) => {
    const id = `well-${well.well_id}`;
    const isExpanded = expandedNodes[id];
    const isSelected = selectedNode === id;
    return (
        <div>
            <div draggable onDragStart={(e) => onWellDragStart(e, well)} onClick={() => onWellInspect(well, id)} onDoubleClick={() => onOpenWell(well.well_id, well.well_name)} onContextMenu={(e) => onContextMenu(e, 'well', well, id)} className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${isSelected ? 'bg-elevated' : 'hover:bg-surface'}`} style={{ paddingLeft: '4px', paddingRight: '8px' }}>
                {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-accentColor" />}
                <div onClick={(e) => onToggleNode(id, e)} className="mr-1 text-text-disabled hover:text-text-secondary cursor-pointer">{isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}</div>
                <Droplet size={14} className="text-accentColor mr-2 flex-shrink-0" />
                <span className="text-[12px] text-text-primary font-inter font-medium truncate">{well.well_name}</span>
                <button type="button" title="Open data coverage pane" onClick={(e) => { e.stopPropagation(); onOpenCoverage(well.well_id, well.well_name); }} className="ml-auto shrink-0 p-0.5 text-text-disabled hover:text-text-secondary"><PanelTopOpen size={11} /></button>
            </div>
            {isExpanded && <CanvasFolder wellId={well.well_id} wellName={well.well_name} canvases={canvases} expandedNodes={expandedNodes} selectedNode={selectedNode} onToggleById={onToggleNodeById} onNodeClick={onNodeClick} onSetActiveWell={onSetActiveWell} onSetActiveCanvas={onSetActiveCanvas} onOpenCanvas={onOpenCanvas} onSetCurrentView={onSetCurrentView} onContextMenu={onContextMenu} onCanvasDragStart={onCanvasDragStart} />}
            {isExpanded && well.datasets.map((dataset) => (
                <DatasetNode key={dataset.id} dataset={dataset} well={well} selectedNode={selectedNode} expandedNodes={expandedNodes} formationTops={formationTops} projectUnit={projectUnit} onDragStart={onDatasetDragStart} onInspect={onDatasetInspect} onContextMenu={onContextMenu} onToggleNode={onToggleNode} onCurveDragStart={onCurveDragStart} onCurveInspect={onCurveInspect} onSelectNode={onSelectNode} fetchFormationTops={fetchFormationTops} />
            ))}
            {isExpanded && <CoverageNode wellId={well.well_id} wellName={well.well_name} selectedNode={selectedNode} expandedNodes={expandedNodes} onToggleNode={onToggleNode} onOpenCoverage={onOpenCoverage} />}
        </div>
    );
};

export default React.memo(WellNode);

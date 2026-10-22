// INVARIANT: Must be a module-level component (not defined inside another component).
// Inner function components break native drag—see CurveNode.tsx for details.
import React from 'react';
import { ChevronDown, ChevronRight, Database, FlaskConical, GitBranch, Cpu, Layers, Waves } from 'lucide-react';
import type { Curve, Dataset, Well, ZoneNode } from '../types';
import CurveNode from './CurveNode';

interface CanvasItem { canvasId: string; name: string; }

function getDatasetIcon(type: string) {
    switch (type) {
        case 'formation_tops': return Layers;
        case 'zonation': return Layers;
        case 'core': return FlaskConical;
        case 'interpreted': return GitBranch;
        case 'synthetic': return Cpu;
        default: return Database;
    }
}

interface FormationTopNode {
    depth: number;
    value: string;
    curveId: string;
}

type ContextMenuNode = Curve | FormationTopNode;

/** Human label for a stored waveform shape: [levels, 13, 512] → "13×512". */
function waveformShapeLabel(shape: number[] | undefined): string {
    if (!shape || shape.length < 2) return '';
    const trailing = shape.slice(1);
    return trailing.length >= 2 ? `${trailing[0]}×${trailing[1]}` : `${trailing[0]} samples`;
}

interface Props {
    dataset: Dataset;
    well: Well;
    selectedNode: string | null;
    expandedNodes: Record<string, boolean>;
    formationTops: Record<string, { depth: number; value: string }[]>;
    projectUnit: string;
    onDragStart: (e: React.DragEvent<HTMLDivElement>, well: Well, dataset: Dataset) => void;
    onInspect: (dataset: Dataset, well: Well, nodeId: string) => void;
    onContextMenu: (e: React.MouseEvent, type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top' | 'zone', node: Well | Dataset | ContextMenuNode | CanvasItem | ZoneNode, nodeId: string) => void;
    onToggleNode: (id: string, e: React.MouseEvent) => void;
    onCurveDragStart: (e: React.DragEvent<HTMLDivElement>, well: Well, curve: Curve) => void;
    onCurveInspect: (curve: Curve, dataset: Dataset, well: Well, nodeId: string) => void;
    onSelectNode: (id: string) => void;
    fetchFormationTops: (wellId: string, curveId: string) => void;
}

const DatasetNode: React.FC<Props> = ({ dataset, well, selectedNode, expandedNodes, formationTops, projectUnit, onDragStart, onInspect, onContextMenu, onToggleNode, onCurveDragStart, onCurveInspect, onSelectNode, fetchFormationTops }) => {
    const id = `dataset-${dataset.id}`;
    const isExpanded = expandedNodes[id];
    const isSelected = selectedNode === id;
    const DatasetIcon = getDatasetIcon(dataset.dataset_type);
    return (
        <div>
            <div draggable onDragStart={(e) => onDragStart(e, well, dataset)} onClick={() => onInspect(dataset, well, id)} onContextMenu={(e) => onContextMenu(e, 'dataset', dataset, id)} className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${isSelected ? 'bg-elevated' : 'hover:bg-surface'}`} style={{ paddingLeft: '16px', paddingRight: '8px' }}>
                {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-accentColor" />}
                <div onClick={(e) => onToggleNode(id, e)} className="mr-1 text-text-disabled hover:text-text-secondary cursor-pointer">{isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}</div>
                <DatasetIcon size={14} className="text-text-muted mr-2 flex-shrink-0" />
                <span className="text-[11px] text-text-secondary font-inter truncate">{dataset.name}</span>
                {dataset.waveform_channels && dataset.waveform_channels.length > 0 && (
                    <span
                        className="ml-1 inline-flex items-center gap-0.5 text-[9px] text-text-muted font-inter flex-shrink-0"
                        title={`Waveform channels: ${dataset.waveform_channels.map((wf) => wf.channel_name).join(', ')}`}
                    >
                        <Waves size={9} className="text-accentColor" />
                        {dataset.waveform_channels.length}
                    </span>
                )}
            </div>
            {isExpanded && dataset.curves.map((curve) => (
                <CurveNode key={curve.curve_id} curve={curve} dataset={dataset} well={well} selectedNode={selectedNode} expandedNodes={expandedNodes} formationTops={formationTops} projectUnit={projectUnit} onDragStart={onCurveDragStart} onInspect={onCurveInspect} onContextMenu={onContextMenu} onToggleNode={onToggleNode} onSelectNode={onSelectNode} fetchFormationTops={fetchFormationTops} />
            ))}
            {isExpanded && (dataset.waveform_channels ?? []).map((wf) => (
                <div
                    key={`wf-${wf.channel_name}`}
                    className="flex items-center justify-between h-[24px] select-none hover:bg-surface"
                    style={{ paddingLeft: '36px', paddingRight: '8px' }}
                    title={`${wf.channel_name}: ${wf.n_levels} levels, ${wf.value_dtype}`}
                >
                    <span className="flex items-center gap-1.5 min-w-0">
                        <Waves size={9} className="text-text-muted shrink-0" />
                        <span className="text-[10px] text-text-secondary font-inter truncate">{wf.channel_name}</span>
                    </span>
                    <span className="text-[10px] text-text-muted font-mono shrink-0">{waveformShapeLabel(wf.shape)}</span>
                </div>
            ))}
            {isExpanded && dataset.dataset_type === 'zonation' && (dataset.zones ?? []).map((zone) => (
                <div
                    key={zone.id}
                    onContextMenu={(e) => onContextMenu(e, 'zone', { ...zone, datasetId: dataset.id }, `zone|${dataset.id}|${zone.id}`)}
                    className="flex items-center justify-between h-[24px] select-none hover:bg-surface"
                    style={{ paddingLeft: '36px', paddingRight: '8px' }}
                >
                    <span className="text-[10px] text-text-secondary font-inter truncate">{zone.name}</span>
                    <span className="text-[10px] text-text-muted font-mono shrink-0">
                        {zone.top_md?.toFixed(1)}-{zone.base_md?.toFixed(1)}
                    </span>
                </div>
            ))}
        </div>
    );
};

export default React.memo(DatasetNode);

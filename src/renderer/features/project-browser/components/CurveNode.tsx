// INVARIANT: CurveNode MUST be a separate file, never defined inside another component.
// Inner function components get new references on re-render, causing React to
// unmount/remount the DOM element, which silently cancels native drag operations.
// See: HANDOFF.md drag-drop regression history.

import React, { useEffect } from 'react';
import { ChevronDown, ChevronRight, Type } from 'lucide-react';
import type { Curve, Dataset, Well } from '../types';
import { FormationTopRow } from './FormationTopRow';

interface FormationTopNode {
    depth: number;
    value: string;
    curveId: string;
}

type ContextMenuNode = Curve | FormationTopNode;

interface CurveNodeProps {
    curve: Curve;
    dataset: Dataset;
    well: Well;
    selectedNode: string | null;
    expandedNodes: Record<string, boolean>;
    formationTops: Record<string, { depth: number; value: string }[]>;
    projectUnit: string;
    onDragStart: (event: React.DragEvent<HTMLDivElement>, well: Well, curve: Curve) => void;
    onInspect: (curve: Curve, dataset: Dataset, well: Well, nodeId: string) => void;
    onContextMenu: (e: React.MouseEvent, type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top' | 'zone', node: ContextMenuNode | { name: string; id: string; datasetId: string; top_md: number | null; base_md: number | null }, nodeId: string) => void;
    onToggleNode: (id: string, e: React.MouseEvent) => void;
    onSelectNode: (id: string) => void;
    fetchFormationTops: (wellId: string, curveId: string) => void;
}

const CurveNode: React.FC<CurveNodeProps> = ({
    curve, dataset, well,
    selectedNode, expandedNodes, formationTops, projectUnit,
    onDragStart, onInspect, onContextMenu, onToggleNode, onSelectNode, fetchFormationTops,
}) => {
    const id = `curve-${dataset.id}-${curve.name}`;
    const isSelected = selectedNode === id;
    const isDepth = curve.name.toUpperCase() === 'DEPT' || curve.name.toUpperCase() === 'DEPTH';
    const isText = curve.curve_type === 'text';
    const color = isText ? 'var(--color-agent)' : 'var(--color-success)';
    const isExpanded = expandedNodes[id];
    const tops = formationTops[curve.curve_id] || [];

    useEffect(() => {
        if (isExpanded && isText && curve.name === 'TOPS' && !tops.length) {
            fetchFormationTops(well.well_id, curve.curve_id);
        }
    }, [isExpanded, isText, curve.name, curve.curve_id, well.well_id, fetchFormationTops, tops.length]);

    return (
        <>
            <div
                id={id}
                draggable={!isDepth}
                onDragStart={(event) => onDragStart(event, well, curve)}
                onClick={() => onInspect(curve, dataset, well, id)}
                onContextMenu={(e) => onContextMenu(e, 'curve', curve, id)}
                className={`flex items-center h-[28px] select-none group transition-colors ${isDepth ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'} ${isSelected ? 'bg-elevated' : 'hover:bg-surface'}`}
                style={{ paddingLeft: '40px', paddingRight: '8px' }}
            >
                {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-accentColor" />}
                <div onClick={(e) => { e.stopPropagation(); onToggleNode(id, e); }} className="mr-1 text-text-disabled hover:text-text-secondary cursor-pointer">
                    {isText ? (isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />) : null}
                </div>
                {isText ? <Type size={12} className="mr-2 text-agent flex-shrink-0" /> : <div className="w-2 h-2 rounded-full mr-2 flex-shrink-0" style={{ backgroundColor: isDepth ? 'transparent' : color, border: isDepth ? `1px solid ${color}` : 'none' }} />}
                <span className={`font-jetbrains text-[11px] truncate ${isDepth ? 'text-text-disabled' : 'text-[#C9D1D9]'}`}>{curve.name}</span>
            </div>
            {isExpanded && tops.map((top) => (
                <FormationTopRow
                    key={`top-${curve.curve_id}-${top.depth}`}
                    depth={top.depth}
                    value={top.value}
                    projectUnit={projectUnit}
                    isSelected={selectedNode === `top-${curve.curve_id}-${top.depth}`}
                    onSelect={() => onSelectNode(`top-${curve.curve_id}-${top.depth}`)}
                    onContextMenu={(e: React.MouseEvent) => onContextMenu(e, 'top', { ...top, curveId: curve.curve_id }, `top-${curve.curve_id}-${top.depth}`)}
                />
            ))}
        </>
    );
};

export default React.memo(CurveNode);

// INVARIANT: CurveNode MUST be a separate file, never defined inside another component.
// Inner function components get new references on re-render, causing React to
// unmount/remount the DOM element, which silently cancels native drag operations.
// See: HANDOFF.md drag-drop regression history.

import React, { useEffect } from 'react';
import { ChevronDown, ChevronRight, Type } from 'lucide-react';
import type { Curve, Dataset, Well } from '../types';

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
    onContextMenu: (e: React.MouseEvent, type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top', node: any, nodeId: string) => void;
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
    const color = isText ? '#8B5CF6' : '#22C55E';
    const isExpanded = expandedNodes[id];
    const isTopsCurve = isText && curve.name === 'TOPS';
    const tops = formationTops[curve.curve_id] || [];

    useEffect(() => {
        if (isExpanded && isTopsCurve && !formationTops[curve.curve_id]) {
            fetchFormationTops(well.well_id, curve.curve_id);
        }
    }, [isExpanded, isTopsCurve, curve.curve_id, well.well_id, fetchFormationTops, formationTops]);

    return (
        <>
            <div
                id={id}
                draggable={!isDepth}
                onDragStart={(event) => onDragStart(event, well, curve)}
                onClick={() => onInspect(curve, dataset, well, id)}
                onContextMenu={(e) => onContextMenu(e, 'curve', curve, id)}
                className={`flex items-center h-[28px] select-none group transition-colors ${isDepth ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'} ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
                style={{ paddingLeft: '40px', paddingRight: '8px' }}
            >
                {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-[#3B82F6]" />}
                <div onClick={(e) => { e.stopPropagation(); onToggleNode(id, e); }} className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">
                    {isText ? (isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />) : null}
                </div>
                {isText ? <Type size={12} className="mr-2 text-[#8B5CF6] flex-shrink-0" /> : <div className="w-2 h-2 rounded-full mr-2 flex-shrink-0" style={{ backgroundColor: isDepth ? 'transparent' : color, border: isDepth ? `1px solid ${color}` : 'none' }} />}
                <span className={`font-jetbrains text-[11px] truncate ${isDepth ? 'text-[#4B5563]' : 'text-[#C9D1D9]'}`}>{curve.name}</span>
            </div>
            {isExpanded && tops.map((top) => {
                const topNodeId = `top-${curve.curve_id}-${top.depth}`;
                const isTopSelected = selectedNode === topNodeId;
                return (
                    <div
                        key={topNodeId}
                        onClick={() => onSelectNode(topNodeId)}
                        onContextMenu={(e) => onContextMenu(e, 'top', { ...top, curveId: curve.curve_id }, topNodeId)}
                        className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${isTopSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
                        style={{ paddingLeft: '60px', paddingRight: '8px' }}
                    >
                        {isTopSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-[#3B82F6]" />}
                        <span className="font-jetbrains text-[11px] text-[#94A3B8]">{top.value}</span>
                        <span className="font-jetbrains text-[10px] text-[#64748B] ml-2">{top.depth.toFixed(1)} {projectUnit}</span>
                    </div>
                );
            })}
        </>
    );
};

export default React.memo(CurveNode);

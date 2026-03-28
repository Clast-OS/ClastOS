import React, { useCallback } from 'react';
import { Database, FlaskConical, GitBranch, Cpu, Layers, ChevronDown, ChevronRight, Type } from 'lucide-react';
import type { Dataset, Well, Curve } from '../features/project-browser/types';
import { CURVE_DRAG_MIME } from '../shared/types/drag';

interface DatasetNodeProps {
  dataset: Dataset;
  well: Well;
  isSelected: boolean;
  isExpanded: boolean;
  selectedNode: string | null;
  projectUnit: string;
  onToggleNode: (id: string, e: React.MouseEvent) => void;
  onInspect: (dataset: Dataset, well: Well, nodeId: string) => void;
  onContextMenu: (e: React.MouseEvent, type: string, node: any, nodeId: string) => void;
  onDragStart: (event: React.DragEvent<HTMLDivElement>, well: Well, dataset: Dataset) => void;
  onCurveInspect: (curve: Curve, dataset: Dataset, well: Well, nodeId: string) => void;
  onCurveContextMenu: (e: React.MouseEvent, type: string, node: any, nodeId: string) => void;
  onSelectCurveNode: (id: string) => void;
}

export const DatasetNode: React.FC<DatasetNodeProps> = ({
  dataset,
  well,
  isSelected,
  isExpanded,
  selectedNode,
  projectUnit,
  onToggleNode,
  onInspect,
  onContextMenu,
  onDragStart,
  onCurveInspect,
  onCurveContextMenu,
  onSelectCurveNode,
}) => {
  const getDatasetIcon = useCallback((datasetType: string) => {
    switch (datasetType) {
      case 'formation_tops':
        return Layers;
      case 'core':
        return FlaskConical;
      case 'interpreted':
        return GitBranch;
      case 'synthetic':
        return Cpu;
      default:
        return Database;
    }
  }, []);

  const handleCurveDragStart = useCallback(
    (event: React.DragEvent<HTMLDivElement>, curve: Curve) => {
      const payload = {
        curveId: curve.curve_id,
        curveName: curve.name,
        unit: curve.curve_type === 'text' ? 'text' : projectUnit,
        wellId: well.well_id,
        wellName: well.well_name,
      };
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData(CURVE_DRAG_MIME, JSON.stringify(payload));
      event.dataTransfer.setData('text/plain', curve.name);
    },
    [well.well_id, well.well_name, projectUnit]
  );

  const id = `dataset-${dataset.id}`;
  const DatasetIcon = getDatasetIcon(dataset.dataset_type);

  return (
    <div key={id}>
      <div
        draggable
        onDragStart={(event) => onDragStart(event, well, dataset)}
        onClick={() => onInspect(dataset, well, id)}
        onContextMenu={(e) => onContextMenu(e, 'dataset', dataset, id)}
        className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${
          isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'
        }`}
        style={{ paddingLeft: '16px', paddingRight: '8px' }}
      >
        {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-[#3B82F6]" />}
        <div
          onClick={(e) => onToggleNode(id, e)}
          className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer"
        >
          {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </div>
        <DatasetIcon size={14} className="text-[#64748B] mr-2 flex-shrink-0" />
        <span className="text-[11px] text-[#94A3B8] font-inter truncate">{dataset.name}</span>
      </div>
      {isExpanded &&
        dataset.curves.map((curve) => {
          const curveNodeId = `curve-${dataset.id}-${curve.name}`;
          const isDepth = curve.name.toUpperCase() === 'DEPT' || curve.name.toUpperCase() === 'DEPTH';
          const isText = curve.curve_type === 'text';
          const color = isText ? '#8B5CF6' : '#22C55E';

          return (
            <div
              key={curve.curve_id}
              id={curveNodeId}
              draggable={!isDepth}
              onDragStart={(event) => handleCurveDragStart(event, curve)}
              onClick={() => {
                onSelectCurveNode(curveNodeId);
                onCurveInspect(curve, dataset, well, curveNodeId);
              }}
              onContextMenu={(e) => onCurveContextMenu(e, 'curve', curve, curveNodeId)}
              className={`flex items-center h-[26px] select-none group transition-colors ${
                isDepth ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
              } ${selectedNode === curveNodeId ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
              style={{ paddingLeft: '40px', paddingRight: '8px' }}
            >
              {selectedNode === curveNodeId && (
                <div className="absolute left-0 w-[2px] h-[26px] bg-[#3B82F6]" />
              )}
              {isText ? (
                <Type size={12} className="mr-2 text-[#8B5CF6] flex-shrink-0" />
              ) : (
                <div
                  className="w-2 h-2 rounded-full mr-2 flex-shrink-0"
                  style={{
                    backgroundColor: isDepth ? 'transparent' : color,
                    border: isDepth ? `1px solid ${color}` : 'none',
                  }}
                />
              )}
              <span
                className={`font-jetbrains text-[11px] truncate ${
                  isDepth ? 'text-[#4B5563]' : 'text-[#C9D1D9]'
                }`}
              >
                {curve.name}
              </span>
            </div>
          );
        })}
    </div>
  );
};

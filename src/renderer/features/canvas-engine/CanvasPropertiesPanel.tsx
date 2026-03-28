import React from 'react';
import PropertiesPanel, { type ProjectCurveInspector, type ProjectDatasetInspector, type ProjectWellInspector } from './PropertiesPanel';
import type { CurveData, CurveOnTrack, Track } from './models';
import type { CurvePresetId } from './curvePresets';

interface CurveContext {
    panelId: string;
    track: Track;
    curve: CurveOnTrack;
}

interface RawCurveMetadata {
    dataset_name?: string;
    point_count?: number;
    depth_from?: number;
    depth_to?: number;
}

interface CanvasPropertiesPanelProps {
    isOpen: boolean;
    selectedCurveContext: CurveContext | null;
    selectedTrack: Track | null;
    selectedCurveSubItem?: 'curve' | 'shading' | null;
    selectedCurveData: CurveData | null;
    selectedCurveMetadata: RawCurveMetadata | null;
    inspectorCurve: ProjectCurveInspector | null;
    inspectorDataset: ProjectDatasetInspector | null;
    inspectorWell: ProjectWellInspector | null;
    onClose: () => void;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    onUpdateTrack: (updates: Partial<Track>) => void;
    onApplyPreset: (presetId: CurvePresetId) => void;
    onRemoveCurve: () => void;
    onRemoveTrack: () => void;
    onMoveTrackLeft?: () => void;
    onMoveTrackRight?: () => void;
    onSetTrackScaleType?: (scaleType: 'linear' | 'log') => void;
    onReorderCurve?: (direction: -1 | 1) => void;
}

const CanvasPropertiesPanel: React.FC<CanvasPropertiesPanelProps> = ({
    isOpen, selectedCurveContext, selectedTrack, selectedCurveSubItem, selectedCurveData,
    selectedCurveMetadata, inspectorCurve, inspectorDataset, inspectorWell, onClose,
    onUpdateCurve, onUpdateTrack, onApplyPreset, onRemoveCurve, onRemoveTrack,
    onMoveTrackLeft, onMoveTrackRight, onSetTrackScaleType, onReorderCurve,
}) => {
    if (!isOpen) return null;
    const curveMetadata = selectedCurveMetadata
        ? { datasetName: selectedCurveMetadata.dataset_name, pointCount: selectedCurveMetadata.point_count, depthFrom: selectedCurveMetadata.depth_from, depthTo: selectedCurveMetadata.depth_to }
        : null;
    return (
        <PropertiesPanel
            curve={selectedCurveContext?.curve ?? null}
            subItem={selectedCurveSubItem}
            track={selectedCurveContext?.track ?? selectedTrack}
            curveData={selectedCurveData}
            curveMetadata={curveMetadata}
            projectCurve={inspectorCurve}
            projectDataset={inspectorDataset}
            projectWell={inspectorWell}
            onClose={onClose}
            onUpdateCurve={onUpdateCurve}
            onUpdateTrack={onUpdateTrack}
            onApplyPreset={onApplyPreset}
            onRemoveCurve={onRemoveCurve}
            onRemoveTrack={onRemoveTrack}
            onMoveTrackLeft={onMoveTrackLeft}
            onMoveTrackRight={onMoveTrackRight}
            onSetTrackScaleType={onSetTrackScaleType}
            onReorderCurve={onReorderCurve}
            curveIndex={selectedCurveContext ? selectedCurveContext.track.curves.findIndex((c) => c.instanceId === selectedCurveContext.curve.instanceId) : undefined}
            totalCurves={selectedCurveContext ? selectedCurveContext.track.curves.length : undefined}
        />
    );
};

export default CanvasPropertiesPanel;

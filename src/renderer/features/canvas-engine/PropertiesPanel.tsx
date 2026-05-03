import React from 'react';
import type { CurveData, CurveOnTrack, Track } from './models';
import type { CurvePresetId } from './curvePresets';
import type { ProjectCurveInspector, ProjectDatasetInspector, ProjectWellInspector } from './projectInspectorTypes';
import ProjectInspectorSection from './ProjectInspectorSection';
import CurvePropertiesSection from './CurvePropertiesSection';
import ShadingPropertiesSection from './ShadingPropertiesSection';
import TrackPropertiesSection from './TrackPropertiesSection';

export type { ProjectCurveInspector, ProjectDatasetInspector, ProjectWellInspector } from './projectInspectorTypes';

interface CurveMetadata {
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
}

interface PropertiesPanelProps {
    curve: CurveOnTrack | null;
    track: Track | null;
    curveData: CurveData | null;
    subItem?: 'curve' | 'shading' | null;
    curveMetadata: CurveMetadata | null;
    projectCurve?: ProjectCurveInspector | null;
    projectDataset?: ProjectDatasetInspector | null;
    projectWell?: ProjectWellInspector | null;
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
    onApplyFill?: (mode: 'left' | 'right' | 'reference') => void;
    curveIndex?: number;
    totalCurves?: number;
}

const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
    curve, track, curveData, curveMetadata, projectCurve, projectDataset, projectWell, subItem, onClose, onUpdateCurve, onUpdateTrack, onApplyPreset, onRemoveCurve, onRemoveTrack, onMoveTrackLeft, onMoveTrackRight, onSetTrackScaleType, onReorderCurve, onApplyFill, curveIndex, totalCurves,
}) => {
    if (!curve && !track && !projectCurve && !projectDataset && !projectWell) return null;
    const title = curve && subItem === 'shading' ? `${curve.fill?.displayName ?? 'Shading'} Properties` : curve ? `${curve.displayName ?? curve.curveName} Properties` : projectCurve ? `${projectCurve.curveName} Properties` : projectDataset ? `${projectDataset.datasetName} Properties` : projectWell ? `${projectWell.wellName} Properties` : 'Track Properties';
    return (
        <div className="w-full h-full bg-base overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b border-borderColor">
                <div className="text-white font-semibold font-inter">{title}</div>
                <button type="button" onClick={onClose} className="text-text-secondary hover:text-white">Close</button>
            </div>
            {!curve && !track && <ProjectInspectorSection projectCurve={projectCurve} projectDataset={projectDataset} projectWell={projectWell} />}
            {curve && subItem !== 'shading' && <CurvePropertiesSection curve={curve} curveData={curveData} curveMetadata={curveMetadata} onUpdateCurve={onUpdateCurve} onApplyPreset={onApplyPreset} onRemoveCurve={onRemoveCurve} onReorderCurve={onReorderCurve} onApplyFill={onApplyFill} curveIndex={curveIndex} totalCurves={totalCurves} />}
            {curve && subItem === 'shading' && <ShadingPropertiesSection curve={curve} onUpdateCurve={onUpdateCurve} onReorderCurve={onReorderCurve} curveIndex={curveIndex} totalCurves={totalCurves} />}
            {!curve && track && <TrackPropertiesSection track={track} onUpdateTrack={onUpdateTrack} onRemoveTrack={onRemoveTrack} onMoveTrackLeft={onMoveTrackLeft} onMoveTrackRight={onMoveTrackRight} onSetTrackScaleType={onSetTrackScaleType} />}
        </div>
    );
};

export default PropertiesPanel;

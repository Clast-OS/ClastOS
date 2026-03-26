import React from 'react';
import type { CurveData, CurveOnTrack, Track } from './models';
import type { CurvePresetId } from './curvePresets';
import ProjectInspectorSection from './ProjectInspectorSection';
import CurvePropertiesSection from './CurvePropertiesSection';
import ShadingPropertiesSection from './ShadingPropertiesSection';
import TrackPropertiesSection from './TrackPropertiesSection';

interface CurveMetadata {
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
}

export interface ProjectCurveInspector {
    curveName: string;
    curveId: string;
    wellId: string;
    wellName: string;
    unit: string;
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
    minValue?: number | null;
    maxValue?: number | null;
    meanValue?: number | null;
    statsLoading?: boolean;
    category?: string;
}

export interface ProjectDatasetInspector {
    datasetId: string;
    datasetName: string;
    wellId: string;
    wellName: string;
    curveCount: number;
}

export interface ProjectWellInspector {
    wellId: string;
    wellName: string;
    datasetCount: number;
    curveCount: number;
    unitSystem?: 'ft' | 'm';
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
    curveIndex?: number;
    totalCurves?: number;
}

const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
    curve,
    track,
    curveData,
    curveMetadata,
    projectCurve,
    projectDataset,
    projectWell,
    subItem,
    onClose,
    onUpdateCurve,
    onUpdateTrack,
    onApplyPreset,
    onRemoveCurve,
    onRemoveTrack,
    onMoveTrackLeft,
    onMoveTrackRight,
    onSetTrackScaleType,
    onReorderCurve,
    curveIndex,
    totalCurves,
}) => {
    if (!curve && !track && !projectCurve && !projectDataset && !projectWell) {
        return null;
    }

    const title = curve && subItem === 'shading'
        ? `${curve.fill?.displayName ?? 'Shading'} Properties`
        : curve
            ? `${curve.displayName ?? curve.curveName} Properties`
            : projectCurve
                ? `${projectCurve.curveName} Properties`
                : projectDataset
                    ? `${projectDataset.datasetName} Properties`
                    : projectWell
                        ? `${projectWell.wellName} Properties`
                        : 'Track Properties';

    return (
        <div className="absolute inset-y-0 right-0 w-[320px] bg-[#0D1117]/95 border-l border-[#2D3748] backdrop-blur-sm z-20 overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2D3748]">
                <div className="text-white font-semibold font-inter">
                    {title}
                </div>
                <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
                    Close
                </button>
            </div>

            {!curve && !track && (
                <ProjectInspectorSection
                    projectCurve={projectCurve}
                    projectDataset={projectDataset}
                    projectWell={projectWell}
                />
            )}

            {curve && subItem !== 'shading' && (
                <CurvePropertiesSection
                    curve={curve}
                    curveData={curveData}
                    curveMetadata={curveMetadata}
                    onUpdateCurve={onUpdateCurve}
                    onApplyPreset={onApplyPreset}
                    onRemoveCurve={onRemoveCurve}
                    onReorderCurve={onReorderCurve}
                    curveIndex={curveIndex}
                    totalCurves={totalCurves}
                />
            )}

            {curve && subItem === 'shading' && (
                <ShadingPropertiesSection
                    curve={curve}
                    onUpdateCurve={onUpdateCurve}
                    onReorderCurve={onReorderCurve}
                    curveIndex={curveIndex}
                    totalCurves={totalCurves}
                />
            )}

            {!curve && track && (
                <TrackPropertiesSection
                    track={track}
                    onUpdateTrack={onUpdateTrack}
                    onRemoveTrack={onRemoveTrack}
                    onMoveTrackLeft={onMoveTrackLeft}
                    onMoveTrackRight={onMoveTrackRight}
                    onSetTrackScaleType={onSetTrackScaleType}
                />
            )}
        </div>
    );
};

export default PropertiesPanel;

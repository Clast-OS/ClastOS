import React from 'react';
import type { ProjectCurveInspector, ProjectDatasetInspector, ProjectWellInspector } from './PropertiesPanel';

interface ProjectInspectorSectionProps {
    projectCurve?: ProjectCurveInspector | null;
    projectDataset?: ProjectDatasetInspector | null;
    projectWell?: ProjectWellInspector | null;
}

const ProjectInspectorSection: React.FC<ProjectInspectorSectionProps> = ({
    projectCurve,
    projectDataset,
    projectWell,
}) => {
    return (
        <>
            {projectCurve && (
                <div className="p-4 space-y-6">
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Identity</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                            <div>Name: {projectCurve.curveName}</div>
                            <div>Well: {projectCurve.wellName}</div>
                            <div>Dataset: {projectCurve.datasetName ?? '-'}</div>
                            <div>Unit: {projectCurve.unit ?? '-'}</div>
                            <div>Points: {projectCurve.pointCount ?? '-'}</div>
                            <div>
                                Depth: {projectCurve.depthFrom ?? '-'} - {projectCurve.depthTo ?? '-'}
                            </div>
                            <div>Category: {projectCurve.category ?? '-'}</div>
                        </div>
                    </section>
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Statistics</div>
                        {projectCurve.statsLoading ? (
                            <div className="space-y-2">
                                <div className="h-3 w-32 rounded-[6px] bg-[#1F2937] animate-pulse" />
                                <div className="h-3 w-28 rounded-[6px] bg-[#1F2937] animate-pulse" />
                                <div className="h-3 w-36 rounded-[6px] bg-[#1F2937] animate-pulse" />
                            </div>
                        ) : (
                            <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                                <div>Min: {projectCurve.minValue ?? '-'}</div>
                                <div>Max: {projectCurve.maxValue ?? '-'}</div>
                                <div>Mean: {projectCurve.meanValue ?? '-'}</div>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {projectDataset && (
                <div className="p-4 space-y-6">
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Dataset</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                            <div>Name: {projectDataset.datasetName}</div>
                            <div>Well: {projectDataset.wellName}</div>
                            <div>Curves: {projectDataset.curveCount}</div>
                        </div>
                    </section>
                </div>
            )}

            {projectWell && (
                <div className="p-4 space-y-6">
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Well</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                            <div>Name: {projectWell.wellName}</div>
                            <div>Datasets: {projectWell.datasetCount}</div>
                            <div>Curves: {projectWell.curveCount}</div>
                            <div>Unit system: {projectWell.unitSystem ?? '-'}</div>
                        </div>
                    </section>
                </div>
            )}
        </>
    );
};

export default ProjectInspectorSection;

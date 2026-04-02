import React from 'react';
import type { ProjectCurveInspector, ProjectDatasetInspector, ProjectWellInspector } from './PropertiesPanel';
import CurveInspectorCard from './CurveInspectorCard';
import DatasetInspectorCard from './DatasetInspectorCard';
import WellInspectorCard from './WellInspectorCard';

interface ProjectInspectorSectionProps {
    projectCurve?: ProjectCurveInspector | null;
    projectDataset?: ProjectDatasetInspector | null;
    projectWell?: ProjectWellInspector | null;
}

const ProjectInspectorSection: React.FC<ProjectInspectorSectionProps> = ({ projectCurve, projectDataset, projectWell }) => (
    <>
        {projectCurve && <CurveInspectorCard projectCurve={projectCurve} />}
        {projectDataset && <DatasetInspectorCard projectDataset={projectDataset} />}
        {projectWell && <WellInspectorCard projectWell={projectWell} />}
    </>
);

export default ProjectInspectorSection;

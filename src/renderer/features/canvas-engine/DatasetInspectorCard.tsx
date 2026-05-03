import React from 'react';
import type { ProjectDatasetInspector } from './PropertiesPanel';

interface DatasetInspectorCardProps {
    projectDataset: ProjectDatasetInspector;
}

const DatasetInspectorCard: React.FC<DatasetInspectorCardProps> = ({ projectDataset }) => (
    <div className="p-4 space-y-6">
        <section className="space-y-2">
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Dataset</div>
            <div className="font-jetbrains text-sm text-text-primary space-y-1">
                <div>Name: {projectDataset.datasetName}</div>
                <div>Well: {projectDataset.wellName}</div>
                <div>Curves: {projectDataset.curveCount}</div>
            </div>
        </section>
    </div>
);

export default DatasetInspectorCard;

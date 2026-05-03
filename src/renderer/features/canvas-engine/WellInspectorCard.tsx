import React from 'react';
import type { ProjectWellInspector } from './PropertiesPanel';

interface WellInspectorCardProps {
    projectWell: ProjectWellInspector;
}

const WellInspectorCard: React.FC<WellInspectorCardProps> = ({ projectWell }) => (
    <div className="p-4 space-y-6">
        <section className="space-y-2">
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Well</div>
            <div className="font-jetbrains text-sm text-text-primary space-y-1">
                <div>Name: {projectWell.wellName}</div>
                <div>Datasets: {projectWell.datasetCount}</div>
                <div>Curves: {projectWell.curveCount}</div>
                <div>Unit system: {projectWell.unitSystem ?? '-'}</div>
            </div>
        </section>
    </div>
);

export default WellInspectorCard;

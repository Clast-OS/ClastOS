import { useState, useEffect } from 'react';
import type { Well, Dataset } from '../../features/project-browser/types';

export function useProjectBrowserState(wells: Well[]) {
    const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
    const [selectedNode, setSelectedNode] = useState<string | null>(null);

    useEffect(() => {
        if (wells.length > 0 && Object.keys(expandedNodes).length === 0) {
            const initial: Record<string, boolean> = {};
            wells.forEach((well: Well) => {
                initial[`well-${well.well_id}`] = true;
                well.datasets.forEach((ds: Dataset) => {
                    initial[`dataset-${ds.id}`] = true;
                });
                initial[`canvas-folder-${well.well_id}`] = true;
            });
            setExpandedNodes(initial);
        }
    }, [wells]);

    return { expandedNodes, selectedNode, setExpandedNodes, setSelectedNode };
}

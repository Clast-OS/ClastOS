import { useEffect } from 'react';
import type React from 'react';
import type { DeleteConfirm, SavedWorkflow, Well } from '../types';

interface Params {
    containerRef: React.RefObject<HTMLDivElement | null>;
    activeProject: unknown;
    wells: Well[];
    workflows: SavedWorkflow[];
    expandedNodes: Record<string, boolean>;
    selectedNode: string | null;
    deleteConfirm: DeleteConfirm | null;
    setLoading: (v: boolean) => void;
    setExpandedNodes: (v: Record<string, boolean>) => void;
    setContextMenu: (v: null) => void;
    setDeleteConfirm: (v: null) => void;
    refreshProjectBrowser: () => Promise<void>;
}

export function useProjectBrowserEffects({ containerRef, activeProject, wells, workflows, expandedNodes, selectedNode, deleteConfirm, setLoading, setExpandedNodes, setContextMenu, setDeleteConfirm, refreshProjectBrowser }: Params) {
    useEffect(() => {
        if (activeProject && wells.length === 0) {
            setLoading(true);
            refreshProjectBrowser().finally(() => setLoading(false));
        }
    }, [activeProject]);

    useEffect(() => {
        if ((wells.length > 0 || workflows.length > 0) && Object.keys(expandedNodes).length === 0) {
            const initial: Record<string, boolean> = {};
            initial['workflow-folder'] = true;
            wells.forEach((well) => {
                initial[`well-${well.well_id}`] = false;
                well.datasets.forEach((ds) => { initial[`dataset-${ds.id}`] = false; });
                initial[`canvas-folder-${well.well_id}`] = false;
            });
            setExpandedNodes(initial);
        }
    }, [wells, workflows]);

    useEffect(() => {
        const handleClick = () => setContextMenu(null);
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!containerRef.current?.contains(document.activeElement)) return;
            if (e.key === 'Escape') { setDeleteConfirm(null); setContextMenu(null); return; }
            if ((e.key !== 'Delete' && e.key !== 'Backspace') || !selectedNode || deleteConfirm || (e.target as HTMLElement).tagName === 'INPUT') return;
            if (selectedNode.startsWith('well-')) {
                const well = wells.find((w) => `well-${w.well_id}` === selectedNode);
                if (well) { e.preventDefault(); setDeleteConfirm({ type: 'well', name: well.well_name, id: well.well_id, nodeId: selectedNode } as any); }
            } else if (selectedNode.startsWith('workflow-')) {
                const workflowId = selectedNode.replace('workflow-', '');
                const workflow = workflows.find((item) => item.workflow_id === workflowId);
                if (workflow) { e.preventDefault(); setDeleteConfirm({ type: 'workflow', name: workflow.name, id: workflowId, nodeId: selectedNode } as any); }
            } else if (selectedNode.startsWith('dataset-')) {
                const dsId = selectedNode.replace('dataset-', '');
                for (const well of wells) {
                    const ds = well.datasets.find((d) => d.id === dsId);
                    if (ds) { e.preventDefault(); setDeleteConfirm({ type: 'dataset', name: ds.name, id: dsId, nodeId: selectedNode } as any); break; }
                }
            } else if (selectedNode.startsWith('curve-')) {
                const parts = selectedNode.split('-');
                const dsId = parts[1]; const curveName = parts.slice(2).join('-');
                for (const well of wells) {
                    for (const ds of well.datasets) {
                        if (ds.id === dsId) {
                            const curve = ds.curves.find((c) => c.name === curveName);
                            if (curve) { e.preventDefault(); setDeleteConfirm({ type: 'curve', name: curveName, id: curve.curve_id, nodeId: selectedNode } as any); }
                        }
                    }
                }
            } else if (selectedNode.startsWith('zone|')) {
                const [, datasetId, zoneId] = selectedNode.split('|');
                for (const well of wells) {
                    for (const ds of well.datasets) {
                        if (ds.id !== datasetId || ds.dataset_type !== 'zonation') continue;
                        const zone = ds.zones?.find((z) => z.id === zoneId);
                        if (zone) {
                            e.preventDefault();
                            setDeleteConfirm({
                                type: 'zone',
                                name: zone.name,
                                id: zone.id,
                                nodeId: selectedNode,
                                datasetId,
                                topMd: zone.top_md,
                                baseMd: zone.base_md,
                            } as any);
                            return;
                        }
                    }
                }
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [selectedNode, deleteConfirm, wells, workflows]);
}

import { useState, useRef, useEffect, useCallback } from 'react';
import type { Well, ContextMenuState, DeleteConfirm } from '../features/project-browser/types';

export function useProjectBrowserState(wells: Well[], activeProject: { unit_system?: string } | null, refreshProjectBrowser: () => Promise<void>) {
    const [loading, setLoading] = useState(false);
    const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirm | null>(null);
    const [formationTops, setFormationTops] = useState<Record<string, { depth: number; value: string }[]>>({});
    const containerRef = useRef<HTMLDivElement>(null);
    const curveMetaCacheRef = useRef<Record<string, any[]>>({});

    useEffect(() => {
        if (activeProject && wells.length === 0) { setLoading(true); refreshProjectBrowser().finally(() => setLoading(false)); }
    }, [activeProject, wells.length, refreshProjectBrowser]);

    useEffect(() => {
        if (wells.length > 0 && Object.keys(expandedNodes).length === 0) {
            const initial: Record<string, boolean> = {};
            wells.forEach((well) => {
                initial[`well-${well.well_id}`] = true;
                well.datasets.forEach((ds) => { initial[`dataset-${ds.id}`] = true; });
                initial[`canvas-folder-${well.well_id}`] = true;
            });
            setExpandedNodes(initial);
        }
    }, [wells]);

    useEffect(() => {
        const handleClick = () => setContextMenu(null);
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!containerRef.current || !containerRef.current.contains(document.activeElement)) return;
            if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNode && !deleteConfirm && (e.target as HTMLElement).tagName !== 'INPUT') {
                e.preventDefault();
                if (selectedNode.startsWith('well-')) {
                    const wellId = selectedNode.replace('well-', '');
                    const well = wells.find((w) => w.well_id === wellId);
                    if (well) setDeleteConfirm({ type: 'well', name: well.well_name, id: wellId, nodeId: selectedNode });
                } else if (selectedNode.startsWith('dataset-')) {
                    const dsId = selectedNode.replace('dataset-', '');
                    for (const well of wells) { const ds = well.datasets.find((d) => d.id === dsId); if (ds) { setDeleteConfirm({ type: 'dataset', name: ds.name, id: dsId, nodeId: selectedNode }); break; } }
                } else if (selectedNode.startsWith('curve-')) {
                    const parts = selectedNode.split('-'); const dsId = parts[1]; const curveName = parts.slice(2).join('-');
                    for (const well of wells) { for (const ds of well.datasets) { if (ds.id === dsId) { const curve = ds.curves.find((c) => c.name === curveName); if (curve) setDeleteConfirm({ type: 'curve', name: curveName, id: curve.curve_id, nodeId: selectedNode }); } } }
                }
            } else if (e.key === 'Escape') { setDeleteConfirm(null); setContextMenu(null); }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [selectedNode, deleteConfirm, wells]);

    const toggleNode = useCallback((id: string, e: React.MouseEvent) => { e.stopPropagation(); setExpandedNodes(prev => ({ ...prev, [id]: !prev[id] })); }, []);
    const toggleNodeById = useCallback((id: string) => { setExpandedNodes(prev => ({ ...prev, [id]: !prev[id] })); }, []);
    const handleNodeClick = useCallback((id: string) => { setSelectedNode(id); setDeleteConfirm(null); }, []);
    const handleContextMenu = useCallback((e: React.MouseEvent, type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top', node: any, nodeId: string) => { e.preventDefault(); e.stopPropagation(); setSelectedNode(nodeId); setContextMenu({ x: e.clientX, y: e.clientY, type, node, nodeId }); }, []);

    return { loading, expandedNodes, selectedNode, contextMenu, deleteConfirm, formationTops, containerRef, curveMetaCacheRef, setLoading, setExpandedNodes, setSelectedNode, setContextMenu, setDeleteConfirm, setFormationTops, toggleNode, toggleNodeById, handleNodeClick, handleContextMenu };
}

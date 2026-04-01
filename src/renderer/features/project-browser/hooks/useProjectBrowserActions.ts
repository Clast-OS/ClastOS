import { useCallback, useRef } from 'react';
import type React from 'react';
import type { Curve, Dataset, Well, ContextMenuState, DeleteConfirm } from '../types';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME, WELL_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload, type WellDragPayload } from '../../../shared/types/drag';
import { fetchBackendJson } from '../../../lib/backendClient';
import type { AppView } from '../../../shared/stores/appStore';

interface InspectCurvePayload { curveId: string; curveName: string; unit: string; wellId: string; wellName: string; datasetName: string; pointCount: number; depthFrom?: number; depthTo?: number; minValue?: number; maxValue?: number; meanValue?: number; statsLoading: boolean; category: string; }

interface Params {
    canvases: Array<{ canvasId: string; name: string; panels: Array<{ tracks: Array<{ curves: Array<{ wellId: string }> }> }> }>;
    projectUnit: string;
    activeProject: { unit_system?: string } | null;
    setActiveWell: (wellId: string, wellName: string) => void;
    openWellCanvasForWell: (wellId: string, wellName: string) => Promise<string>;
    setCurrentView: (view: AppView) => void;
    inspectProjectCurve: (payload: InspectCurvePayload) => void;
    inspectProjectDataset: (payload: any) => void;
    inspectProjectWell: (payload: any) => void;
    setContextMenu: (v: ContextMenuState | null) => void;
    setDeleteConfirm: (v: DeleteConfirm | null) => void;
    setSelectedNode: (v: string | null) => void;
    setExpandedNodes: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    setFormationTops: React.Dispatch<React.SetStateAction<Record<string, { depth: number; value: string }[]>>>;
    refreshProjectBrowser: () => void;
}

export function useProjectBrowserActions({ canvases, projectUnit, activeProject, setActiveWell, openWellCanvasForWell, setCurrentView, inspectProjectCurve, inspectProjectDataset, inspectProjectWell, setContextMenu, setDeleteConfirm, setSelectedNode, setExpandedNodes, setFormationTops, refreshProjectBrowser }: Params) {
    const curveMetaCacheRef = useRef<Record<string, any[]>>({});

    const handleDelete = async (confirm: DeleteConfirm) => {
        try {
            const port = await window.electronAPI.getBackendPort();
            let url = '';
            if (confirm.type === 'well') url = `http://127.0.0.1:${port}/projects/wells/${confirm.id}`;
            else if (confirm.type === 'dataset') url = `http://127.0.0.1:${port}/projects/datasets/${confirm.id}`;
            else if (confirm.type === 'curve') url = `http://127.0.0.1:${port}/projects/curves/${confirm.id}`;
            else if (confirm.type === 'canvas') url = `http://127.0.0.1:${port}/canvases/${confirm.id}`;
            else if (confirm.type === 'top' && confirm.depth !== undefined) url = `http://127.0.0.1:${port}/text-curve-data/${confirm.id}/${confirm.depth}`;
            const res = await fetch(url, { method: 'DELETE' });
            if (res.ok) { setDeleteConfirm(null); setSelectedNode(null); refreshProjectBrowser(); }
        } catch (err) { console.error('[DELETE] error:', err); }
    };

    const handleOpenWell = async (wellId: string, wellName: string) => {
        setActiveWell(wellId, wellName);
        await openWellCanvasForWell(wellId, wellName);
        setCurrentView('wellCanvas');
        setContextMenu(null);
    };

    const handleCurveDragStart = useCallback((e: React.DragEvent<HTMLDivElement>, well: Well, curve: Curve) => {
        const payload: CurveDragPayload = { curveId: curve.curve_id, curveName: curve.name, unit: curve.curve_type === 'text' ? 'text' : projectUnit, wellId: well.well_id, wellName: well.well_name };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(CURVE_DRAG_MIME, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', curve.name);
    }, [projectUnit]);

    const handleDatasetDragStart = (e: React.DragEvent<HTMLDivElement>, well: Well, dataset: Dataset) => {
        const payload: DatasetDragPayload = { datasetId: dataset.id, datasetName: dataset.name, wellId: well.well_id, wellName: well.well_name };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(DATASET_DRAG_MIME, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', dataset.name);
    };

    const handleWellDragStart = (e: React.DragEvent<HTMLDivElement>, well: Well) => {
        const payload: WellDragPayload = { wellId: well.well_id, wellName: well.well_name };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(WELL_DRAG_MIME, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', well.well_name);
    };

    const toggleNode = useCallback((id: string, e: React.MouseEvent) => { e.stopPropagation(); setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] })); }, []);
    const toggleNodeById = (id: string) => setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
    const handleNodeClick = useCallback((id: string) => { setSelectedNode(id); setDeleteConfirm(null); }, []);

    const handleCurveInspect = useCallback((curve: Curve, dataset: Dataset, well: Well, nodeId: string) => {
        handleNodeClick(nodeId);
        setActiveWell(well.well_id, well.well_name);
        const cached = curveMetaCacheRef.current[well.well_id];
        const meta = cached?.find((item: any) => item.curve_id === curve.curve_id);
        const unit = curve.curve_type === 'text' ? 'text' : (meta?.unit || projectUnit);
        const category = curve.curve_type === 'text' ? 'text' : (meta?.curve_type || 'float');
        inspectProjectCurve({ curveId: curve.curve_id, curveName: curve.name, unit, wellId: well.well_id, wellName: well.well_name, datasetName: dataset.name, pointCount: meta?.point_count ?? curve.point_count, depthFrom: meta?.depth_from, depthTo: meta?.depth_to, minValue: meta?.min_value, maxValue: meta?.max_value, meanValue: meta?.mean_value, statsLoading: !meta, category });
        setCurrentView('wellCanvas');
        (async () => {
            try {
                if (!curveMetaCacheRef.current[well.well_id]) curveMetaCacheRef.current[well.well_id] = await fetchBackendJson<any[]>(`/curves?well_id=${well.well_id}`);
                const curveMeta = curveMetaCacheRef.current[well.well_id]?.find((item: any) => item.curve_id === curve.curve_id);
                if (curveMeta) inspectProjectCurve({ curveId: curve.curve_id, curveName: curve.name, unit: curveMeta.unit || unit, wellId: well.well_id, wellName: well.well_name, datasetName: dataset.name, pointCount: curveMeta.point_count ?? curve.point_count, depthFrom: curveMeta.depth_from, depthTo: curveMeta.depth_to, minValue: curveMeta.min_value, maxValue: curveMeta.max_value, meanValue: curveMeta.mean_value, statsLoading: false, category: curveMeta.curve_type || category });
            } catch { /* ignore metadata fetch errors */ }
        })();
    }, [handleNodeClick, setActiveWell, inspectProjectCurve, setCurrentView, projectUnit]);

    const handleDatasetInspect = (dataset: Dataset, well: Well, nodeId: string) => {
        handleNodeClick(nodeId); setActiveWell(well.well_id, well.well_name);
        inspectProjectDataset({ datasetId: dataset.id, datasetName: dataset.name, wellId: well.well_id, wellName: well.well_name, curveCount: dataset.curves.length });
        setCurrentView('wellCanvas');
    };

    const handleWellInspect = (well: Well, nodeId: string) => {
        handleNodeClick(nodeId); setActiveWell(well.well_id, well.well_name);
        inspectProjectWell({ wellId: well.well_id, wellName: well.well_name, datasetCount: well.datasets.length, curveCount: well.datasets.reduce((t, ds) => t + ds.curves.length, 0), unitSystem: activeProject?.unit_system });
        setCurrentView('wellCanvas');
    };

    const handleContextMenu = useCallback((e: React.MouseEvent, type: ContextMenuState['type'], node: any, nodeId: string) => {
        e.preventDefault(); e.stopPropagation(); setSelectedNode(nodeId); setContextMenu({ x: e.clientX, y: e.clientY, type, node, nodeId });
    }, []);

    const fetchFormationTops = useCallback(async (_wellId: string, topsCurveId: string) => {
        try {
            const port = await window.electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/text-curve-data/${topsCurveId}`);
            if (res.ok) { const data = await res.json(); setFormationTops((prev) => ({ ...prev, [topsCurveId]: data.tops || [] })); }
        } catch (err) { console.error('Failed to fetch formation tops:', err); }
    }, [setFormationTops]);

    const canvasesForWell = (wellId: string) => canvases.filter((c) => c.panels.some((p) => p.tracks.some((t) => t.curves.some((cv) => cv.wellId === wellId))));

    return { handleDelete, handleOpenWell, handleCurveDragStart, handleDatasetDragStart, handleWellDragStart, toggleNode, toggleNodeById, handleNodeClick, handleCurveInspect, handleDatasetInspect, handleWellInspect, handleContextMenu, fetchFormationTops, canvasesForWell };
}

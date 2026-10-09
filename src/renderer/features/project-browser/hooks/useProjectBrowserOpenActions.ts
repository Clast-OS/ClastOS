import { useCallback } from 'react';
import { persistedCanvasIds } from '../../../stores/slices/canvasHelpers';
import { openWellCanvasTab } from '../../../stores/wellCanvasTabs';
import type { Curve, Dataset, Well, ContextMenuState } from '../types';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME, WELL_DRAG_MIME, CANVAS_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload, type WellDragPayload, type CanvasDragPayload } from '../../../shared/types/drag';
import type { AppView } from '../../../shared/stores/appStore';

interface CanvasItem { canvasId: string; name: string; }

export function useProjectBrowserOpenActions(projectUnit: string, setActiveWell: (wellId: string, wellName: string) => void, openWellCanvasForWell: (wellId: string, wellName: string) => Promise<string>, setCurrentView: (view: AppView) => void, setContextMenu: (v: ContextMenuState | null) => void, setSelectedNode: (v: string | null) => void, setDeleteConfirm: (v: any) => void, setExpandedNodes: React.Dispatch<React.SetStateAction<Record<string, boolean>>>, setFormationTops: React.Dispatch<React.SetStateAction<Record<string, { depth: number; value: string }[]>>>, canvases: Array<{ canvasId: string; name: string; panels: Array<{ tracks: Array<{ curves: Array<{ wellId: string }> }> }> }>, saveStatusByCanvasId: Record<string, 'saving' | 'saved' | null | undefined>) {
    const handleOpenWell = useCallback(async (wellId: string, wellName: string) => {
        setActiveWell(wellId, wellName);
        const canvasId = await openWellCanvasForWell(wellId, wellName);
        openWellCanvasTab(canvasId, wellName);
        setCurrentView('wellCanvas');
        setContextMenu(null);
    }, [setActiveWell, openWellCanvasForWell, setCurrentView, setContextMenu]);

    const handleCurveDragStart = useCallback((e: React.DragEvent<HTMLDivElement>, well: Well, curve: Curve) => {
        const payload: CurveDragPayload = { curveId: curve.curve_id, curveName: curve.name, unit: curve.curve_type === 'text' ? 'text' : projectUnit, wellId: well.well_id, wellName: well.well_name };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(CURVE_DRAG_MIME, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', curve.name);
    }, [projectUnit]);

    const handleDatasetDragStart = useCallback((e: React.DragEvent<HTMLDivElement>, well: Well, dataset: Dataset) => {
        const payload: DatasetDragPayload = { datasetId: dataset.id, datasetName: dataset.name, datasetType: dataset.dataset_type, wellId: well.well_id, wellName: well.well_name };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(DATASET_DRAG_MIME, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', dataset.name);
    }, []);

    const handleWellDragStart = useCallback((e: React.DragEvent<HTMLDivElement>, well: Well) => {
        const payload: WellDragPayload = { wellId: well.well_id, wellName: well.well_name };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(WELL_DRAG_MIME, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', well.well_name);
    }, []);

    const handleCanvasDragStart = useCallback((e: React.DragEvent<HTMLDivElement>, canvas: CanvasItem) => {
        const payload: CanvasDragPayload = { canvasId: canvas.canvasId, canvasName: canvas.name };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData(CANVAS_DRAG_MIME, JSON.stringify(payload));
        e.dataTransfer.setData('text/plain', canvas.name);
    }, []);

    const toggleNode = useCallback((id: string, e: React.MouseEvent) => { e.stopPropagation(); setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] })); }, [setExpandedNodes]);
    const toggleNodeById = useCallback((id: string) => setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] })), [setExpandedNodes]);
    const handleNodeClick = useCallback((id: string) => { setSelectedNode(id); setDeleteConfirm(null); }, [setSelectedNode, setDeleteConfirm]);

    const handleContextMenu = useCallback((e: React.MouseEvent, type: ContextMenuState['type'], node: any, nodeId: string) => {
        e.preventDefault(); e.stopPropagation(); setSelectedNode(nodeId); setContextMenu({ x: e.clientX, y: e.clientY, type, node, nodeId });
    }, [setSelectedNode, setContextMenu]);

    const fetchFormationTops = useCallback(async (_wellId: string, topsCurveId: string) => {
        try {
            const port = await window.electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/text-curve-data/${topsCurveId}`);
            if (res.ok) { const data = await res.json(); setFormationTops((prev) => ({ ...prev, [topsCurveId]: data.tops || [] })); }
        } catch (err) { console.error('Failed to fetch formation tops:', err); }
    }, [setFormationTops]);

    const canvasesForWell = useCallback(
        (wellId: string) =>
            canvases.filter(
                (c) =>
                    persistedCanvasIds.has(c.canvasId) &&
                    c.panels.some((p) => p.tracks.some((t) => t.curves.some((cv) => cv.wellId === wellId))),
            ),
        [canvases, saveStatusByCanvasId],
    );

    return { handleOpenWell, handleCurveDragStart, handleDatasetDragStart, handleWellDragStart, handleCanvasDragStart, toggleNode, toggleNodeById, handleNodeClick, handleContextMenu, fetchFormationTops, canvasesForWell };
}

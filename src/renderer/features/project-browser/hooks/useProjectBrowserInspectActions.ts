import { useCallback, useRef } from 'react';
import type { Curve, Dataset, Well } from '../types';
import { fetchBackendJson } from '../../../lib/backendClient';
import type { AppView } from '../../../shared/stores/appStore';
import type { ProjectDatasetInspector, ProjectWellInspector } from '../../../stores/slices/canvasStore.types/canvasStore.types';
import { usePropertiesStore } from '../../../stores/propertiesStore';
import { useCanvasStore } from '../../../stores/canvasStore';

interface InspectCurvePayload { curveId: string; curveName: string; unit: string; wellId: string; wellName: string; datasetName: string; pointCount: number; depthFrom?: number; depthTo?: number; minValue?: number; maxValue?: number; meanValue?: number; statsLoading: boolean; category: string; }

interface CurveMeta {
    curve_id: string;
    unit?: string;
    curve_type?: string;
    point_count?: number;
    depth_from?: number;
    depth_to?: number;
    min_value?: number;
    max_value?: number;
    mean_value?: number;
}

export function useProjectBrowserInspectActions(projectUnit: string, setActiveWell: (wellId: string, wellName: string) => void, setCurrentView: (view: AppView) => void, inspectProjectCurve: (payload: InspectCurvePayload) => void, inspectProjectDataset: (payload: ProjectDatasetInspector) => void, inspectProjectWell: (payload: ProjectWellInspector) => void, activeProject: { unit_system?: string } | null) {
    const curveMetaCacheRef = useRef<Record<string, CurveMeta[]>>({});
    const handleNodeClick = useCallback((_id: string) => {}, []);

    const handleCurveInspect = useCallback((curve: Curve, dataset: Dataset, well: Well, nodeId: string) => {
        handleNodeClick(nodeId);
        setActiveWell(well.well_id, well.well_name);
        // If the curve is already on a canvas track, show its canvas rendering properties.
        // Otherwise fall back to the project-browser metadata view.
        const canvasState = useCanvasStore.getState();
        const canvasCtx = (() => {
            for (const canvas of canvasState.canvases) {
                for (const panel of canvas.panels) {
                    for (const track of panel.tracks) {
                        const hit = track.curves.find(c => c.curveId === curve.curve_id);
                        if (hit) return { canvasId: canvas.canvasId, trackId: track.trackId, instanceId: hit.instanceId };
                    }
                }
            }
            return null;
        })();
        if (canvasCtx) {
            usePropertiesStore.getState().setContext({ type: 'curve', canvasId: canvasCtx.canvasId, trackId: canvasCtx.trackId, instanceId: canvasCtx.instanceId });
        } else {
            usePropertiesStore.getState().setContext({ type: 'db_curve', curveId: curve.curve_id });
        }
        const cached = curveMetaCacheRef.current[well.well_id];
        const meta = cached?.find((item: CurveMeta) => item.curve_id === curve.curve_id);
        const unit = curve.curve_type === 'text' ? 'text' : (meta?.unit || projectUnit);
        const category = curve.curve_type === 'text' ? 'text' : (meta?.curve_type || 'float');
        inspectProjectCurve({ curveId: curve.curve_id, curveName: curve.name, unit, wellId: well.well_id, wellName: well.well_name, datasetName: dataset.name, pointCount: meta?.point_count ?? curve.point_count, depthFrom: meta?.depth_from, depthTo: meta?.depth_to, minValue: meta?.min_value, maxValue: meta?.max_value, meanValue: meta?.mean_value, statsLoading: !meta, category });
        setCurrentView('wellCanvas');
        (async () => {
            try {
                if (!curveMetaCacheRef.current[well.well_id]) curveMetaCacheRef.current[well.well_id] = await fetchBackendJson<CurveMeta[]>(`/curves?well_id=${well.well_id}`);
                const curveMeta = curveMetaCacheRef.current[well.well_id]?.find((item: CurveMeta) => item.curve_id === curve.curve_id);
                if (curveMeta) inspectProjectCurve({ curveId: curve.curve_id, curveName: curve.name, unit: curveMeta.unit || unit, wellId: well.well_id, wellName: well.well_name, datasetName: dataset.name, pointCount: curveMeta.point_count ?? curve.point_count, depthFrom: curveMeta.depth_from, depthTo: curveMeta.depth_to, minValue: curveMeta.min_value, maxValue: curveMeta.max_value, meanValue: curveMeta.mean_value, statsLoading: false, category: curveMeta.curve_type || category });
            } catch { /* ignore metadata fetch errors */ }
        })();
    }, [handleNodeClick, setActiveWell, inspectProjectCurve, setCurrentView, projectUnit]);

    const handleDatasetInspect = useCallback((dataset: Dataset, well: Well, nodeId: string) => {
        handleNodeClick(nodeId); setActiveWell(well.well_id, well.well_name);
        usePropertiesStore.getState().setContext({ type: 'dataset', datasetId: dataset.id });
        inspectProjectDataset({ datasetId: dataset.id, datasetName: dataset.name, wellId: well.well_id, wellName: well.well_name, curveCount: dataset.curves.length });
        setCurrentView('wellCanvas');
    }, [handleNodeClick, setActiveWell, inspectProjectDataset, setCurrentView]);

    const handleWellInspect = useCallback((well: Well, nodeId: string) => {
        handleNodeClick(nodeId); setActiveWell(well.well_id, well.well_name);
        usePropertiesStore.getState().setContext({ type: 'well', wellId: well.well_id });
        inspectProjectWell({ wellId: well.well_id, wellName: well.well_name, datasetCount: well.datasets.length, curveCount: well.datasets.reduce((t, ds) => t + ds.curves.length, 0), unitSystem: activeProject?.unit_system as 'ft' | 'm' | undefined });
        setCurrentView('wellCanvas');
    }, [handleNodeClick, setActiveWell, inspectProjectWell, setCurrentView, activeProject]);

    return { curveMetaCacheRef, handleCurveInspect, handleDatasetInspect, handleWellInspect };
}

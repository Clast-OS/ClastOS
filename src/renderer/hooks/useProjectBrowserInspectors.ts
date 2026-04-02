import { useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../stores/canvasStore';
import { useAppStore } from '../shared/stores/appStore';
import { fetchBackendJson } from '../lib/backendClient';
import type { Well, Curve, Dataset } from '../features/project-browser/types';
import type { InspectWellPayload } from './useProjectBrowser/types';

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

export function useProjectBrowserInspectors(projectUnit: string, curveMetaCacheRef: React.RefObject<Record<string, CurveMeta[]>>) {
  const { setActiveWell, inspectProjectCurve, inspectProjectDataset, inspectProjectWell } = useCanvasStore(
    useShallow((s) => ({ setActiveWell: s.setActiveWell, inspectProjectCurve: s.inspectProjectCurve, inspectProjectDataset: s.inspectProjectDataset, inspectProjectWell: s.inspectProjectWell }))
  );
  const setCurrentView = useAppStore((s) => s.setCurrentView);

  const handleCurveInspect = useCallback((curve: Curve, dataset: Dataset, well: Well, _nodeId: string) => {
    const cachedCurves = curveMetaCacheRef.current[well.well_id];
    const cachedMeta = cachedCurves?.find((item: CurveMeta) => item.curve_id === curve.curve_id);
    const unit = curve.curve_type === 'text' ? 'text' : cachedMeta?.unit || projectUnit;
    const category = curve.curve_type === 'text' ? 'text' : cachedMeta?.curve_type || 'float';
    if (cachedMeta) {
      inspectProjectCurve({ curveId: curve.curve_id, curveName: curve.name, unit, wellId: well.well_id, wellName: well.well_name, datasetName: dataset.name, pointCount: cachedMeta.point_count ?? curve.point_count, depthFrom: cachedMeta.depth_from, depthTo: cachedMeta.depth_to, minValue: cachedMeta.min_value, maxValue: cachedMeta.max_value, meanValue: cachedMeta.mean_value, statsLoading: false, category });
    } else {
      inspectProjectCurve({ curveId: curve.curve_id, curveName: curve.name, unit, wellId: well.well_id, wellName: well.well_name, datasetName: dataset.name, pointCount: curve.point_count, depthFrom: undefined, depthTo: undefined, minValue: undefined, maxValue: undefined, meanValue: undefined, statsLoading: true, category });
    }
    setCurrentView('wellCanvas');
    (async () => {
      try {
        if (!curveMetaCacheRef.current[well.well_id]) {
          const curves = await fetchBackendJson<CurveMeta[]>(`/curves?well_id=${well.well_id}`);
          curveMetaCacheRef.current[well.well_id] = curves;
        }
        const curveMeta = curveMetaCacheRef.current[well.well_id]?.find((item: CurveMeta) => item.curve_id === curve.curve_id);
        if (curveMeta) {
          inspectProjectCurve({ curveId: curve.curve_id, curveName: curve.name, unit: curveMeta.unit || (curve.curve_type === 'text' ? 'text' : projectUnit), wellId: well.well_id, wellName: well.well_name, datasetName: dataset.name, pointCount: curveMeta.point_count ?? curve.point_count, depthFrom: curveMeta.depth_from, depthTo: curveMeta.depth_to, minValue: curveMeta.min_value, maxValue: curveMeta.max_value, meanValue: curveMeta.mean_value, statsLoading: false, category: curveMeta.curve_type || curve.curve_type });
        }
      } catch { /* ignore */ }
    })();
  }, [projectUnit, curveMetaCacheRef, setActiveWell, inspectProjectCurve, setCurrentView]);

  const handleDatasetInspect = useCallback((dataset: Dataset, well: Well, _nodeId: string) => {
    setActiveWell(well.well_id, well.well_name);
    inspectProjectDataset({ datasetId: dataset.id, datasetName: dataset.name, wellId: well.well_id, wellName: well.well_name, curveCount: dataset.curves.length });
    setCurrentView('wellCanvas');
  }, [setActiveWell, inspectProjectDataset, setCurrentView]);

  const handleWellInspect = useCallback((well: Well, _nodeId: string, activeProject: { unit_system?: string } | null) => {
    setActiveWell(well.well_id, well.well_name);
    const datasetCount = well.datasets.length;
    const curveCount = well.datasets.reduce((total, ds) => total + ds.curves.length, 0);
    inspectProjectWell({ wellId: well.well_id, wellName: well.well_name, datasetCount, curveCount, unitSystem: activeProject?.unit_system as InspectWellPayload['unitSystem'] });
    setCurrentView('wellCanvas');
  }, [setActiveWell, inspectProjectWell, setCurrentView]);

  return { handleCurveInspect, handleDatasetInspect, handleWellInspect };
}

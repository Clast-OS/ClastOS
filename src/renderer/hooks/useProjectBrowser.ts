import { useState, useRef, useCallback, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../shared/stores/projectStore';
import { useCanvasStore } from '../stores/canvasStore';
import { useAppStore } from '../shared/stores/appStore';
import { fetchBackendJson } from '../lib/backendClient';
import type { Well, Curve, Dataset } from '../features/project-browser/types';

export const useProjectBrowser = () => {
  const { wells, refreshProjectBrowser, activeProject } = useProjectStore(
    useShallow((s) => ({
      wells: s.wells,
      refreshProjectBrowser: s.refreshProjectBrowser,
      activeProject: s.activeProject,
    }))
  );
  const {
    canvases,
    setActiveCanvas,
    setActiveWell,
    inspectProjectCurve,
    inspectProjectDataset,
    inspectProjectWell,
  } = useCanvasStore(
    useShallow((s) => ({
      canvases: s.canvases,
      setActiveCanvas: s.setActiveCanvas,
      setActiveWell: s.setActiveWell,
      inspectProjectCurve: s.inspectProjectCurve,
      inspectProjectDataset: s.inspectProjectDataset,
      inspectProjectWell: s.inspectProjectWell,
    }))
  );
  const setCurrentView = useAppStore((s) => s.setCurrentView);

  const projectUnit = activeProject?.unit_system ?? 'm';
  const [loading, setLoading] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const curveMetaCacheRef = useRef<Record<string, any[]>>({});

  // Auto-expand on first load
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

  // Auto-load project if active but no wells
  useEffect(() => {
    if (activeProject && wells.length === 0) {
      setLoading(true);
      refreshProjectBrowser().finally(() => setLoading(false));
    }
  }, [activeProject]);

  const handleCurveInspect = useCallback(
    (curve: Curve, dataset: Dataset, well: Well, nodeId: string) => {
      setSelectedNode(nodeId);
      setActiveWell(well.well_id, well.well_name);
      const cachedCurves = curveMetaCacheRef.current[well.well_id];
      const cachedMeta = cachedCurves?.find((item: any) => item.curve_id === curve.curve_id);
      const unit =
        curve.curve_type === 'text' ? 'text' : cachedMeta?.unit || projectUnit;
      const category =
        curve.curve_type === 'text' ? 'text' : cachedMeta?.curve_type || 'float';

      if (cachedMeta) {
        inspectProjectCurve({
          curveId: curve.curve_id,
          curveName: curve.name,
          unit,
          wellId: well.well_id,
          wellName: well.well_name,
          datasetName: dataset.name,
          pointCount: cachedMeta.point_count ?? curve.point_count,
          depthFrom: cachedMeta.depth_from,
          depthTo: cachedMeta.depth_to,
          minValue: cachedMeta.min_value,
          maxValue: cachedMeta.max_value,
          meanValue: cachedMeta.mean_value,
          statsLoading: false,
          category,
        });
      } else {
        inspectProjectCurve({
          curveId: curve.curve_id,
          curveName: curve.name,
          unit,
          wellId: well.well_id,
          wellName: well.well_name,
          datasetName: dataset.name,
          pointCount: curve.point_count,
          depthFrom: undefined,
          depthTo: undefined,
          minValue: undefined,
          maxValue: undefined,
          meanValue: undefined,
          statsLoading: true,
          category,
        });
      }
      setCurrentView('wellCanvas');

      // Fetch metadata async
      (async () => {
        try {
          if (!curveMetaCacheRef.current[well.well_id]) {
            const curves = await fetchBackendJson<any[]>(`/curves?well_id=${well.well_id}`);
            curveMetaCacheRef.current[well.well_id] = curves;
          }
          const curveMeta = curveMetaCacheRef.current[well.well_id]?.find(
            (item: any) => item.curve_id === curve.curve_id
          );
          if (curveMeta) {
            inspectProjectCurve({
              curveId: curve.curve_id,
              curveName: curve.name,
              unit: curveMeta.unit || (curve.curve_type === 'text' ? 'text' : projectUnit),
              wellId: well.well_id,
              wellName: well.well_name,
              datasetName: dataset.name,
              pointCount: curveMeta.point_count ?? curve.point_count,
              depthFrom: curveMeta.depth_from,
              depthTo: curveMeta.depth_to,
              minValue: curveMeta.min_value,
              maxValue: curveMeta.max_value,
              meanValue: curveMeta.mean_value,
              statsLoading: false,
              category: curveMeta.curve_type || curve.curve_type,
            });
          }
        } catch (err) {
          // Ignore metadata fetch errors for inspector.
        }
      })();
    },
    [setActiveWell, inspectProjectCurve, setCurrentView, projectUnit]
  );

  const handleDatasetInspect = useCallback(
    (dataset: Dataset, well: Well, nodeId: string) => {
      setSelectedNode(nodeId);
      setActiveWell(well.well_id, well.well_name);
      inspectProjectDataset({
        datasetId: dataset.id,
        datasetName: dataset.name,
        wellId: well.well_id,
        wellName: well.well_name,
        curveCount: dataset.curves.length,
      });
      setCurrentView('wellCanvas');
    },
    [setActiveWell, inspectProjectDataset, setCurrentView]
  );

  const handleWellInspect = useCallback(
    (well: Well, nodeId: string) => {
      setSelectedNode(nodeId);
      setActiveWell(well.well_id, well.well_name);
      const datasetCount = well.datasets.length;
      const curveCount = well.datasets.reduce((total, ds) => total + ds.curves.length, 0);
      inspectProjectWell({
        wellId: well.well_id,
        wellName: well.well_name,
        datasetCount,
        curveCount,
        unitSystem: activeProject?.unit_system,
      });
      setCurrentView('wellCanvas');
    },
    [setActiveWell, inspectProjectWell, setCurrentView, activeProject]
  );

  return {
    wells,
    canvases,
    loading,
    expandedNodes,
    selectedNode,
    projectUnit,
    curveMetaCacheRef,
    setExpandedNodes,
    setSelectedNode,
    setActiveCanvas,
    handleCurveInspect,
    handleDatasetInspect,
    handleWellInspect,
    refreshProjectBrowser,
  };
};

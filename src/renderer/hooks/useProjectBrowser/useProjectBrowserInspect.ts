import type { Well, Curve, Dataset } from '../../features/project-browser/types';
import type { AppView } from '../../shared/stores/appStore';
import type { InspectCurvePayload, InspectDatasetPayload, InspectWellPayload } from './types';
import { fetchAndInspectCurve } from './fetchAndInspectCurve';

interface Params {
    projectUnit: string;
    activeProject: { unit_system?: string } | null;
    setActiveWell: (wellId: string, wellName: string) => void;
    setCurrentView: (view: AppView) => void;
    inspectProjectCurve: (payload: InspectCurvePayload) => void;
    inspectProjectDataset: (payload: InspectDatasetPayload) => void;
    inspectProjectWell: (payload: InspectWellPayload) => void;
}

export function useProjectBrowserInspect({
    projectUnit, activeProject, setActiveWell, setCurrentView,
    inspectProjectCurve, inspectProjectDataset, inspectProjectWell,
}: Params) {
    const curveMetaCacheRef = { current: {} as Record<string, any[]> };

    const handleCurveInspect = (curve: Curve, dataset: Dataset, well: Well) => {
        const cachedCurves = curveMetaCacheRef.current[well.well_id];
        const cachedMeta = cachedCurves?.find((item: any) => item.curve_id === curve.curve_id);
        const unit = curve.curve_type === 'text' ? 'text' : cachedMeta?.unit || projectUnit;
        const category = curve.curve_type === 'text' ? 'text' : cachedMeta?.curve_type || 'float';
        setActiveWell(well.well_id, well.well_name);
        if (cachedMeta) {
            inspectProjectCurve({
                curveId: curve.curve_id, curveName: curve.name, unit,
                wellId: well.well_id, wellName: well.well_name,
                datasetName: dataset.name,
                pointCount: cachedMeta.point_count ?? curve.point_count,
                depthFrom: cachedMeta.depth_from, depthTo: cachedMeta.depth_to,
                minValue: cachedMeta.min_value, maxValue: cachedMeta.max_value,
                meanValue: cachedMeta.mean_value, statsLoading: false, category,
            });
        } else {
            inspectProjectCurve({
                curveId: curve.curve_id, curveName: curve.name, unit,
                wellId: well.well_id, wellName: well.well_name,
                datasetName: dataset.name, pointCount: curve.point_count,
                depthFrom: undefined, depthTo: undefined,
                minValue: undefined, maxValue: undefined, meanValue: undefined,
                statsLoading: true, category,
            });
        }
        setCurrentView('wellCanvas');
        void fetchAndInspectCurve(curve, dataset, well, projectUnit, inspectProjectCurve, curveMetaCacheRef);
    };

    const handleDatasetInspect = (dataset: Dataset, well: Well) => {
        setActiveWell(well.well_id, well.well_name);
        inspectProjectDataset({
            datasetId: dataset.id, datasetName: dataset.name,
            wellId: well.well_id, wellName: well.well_name,
            curveCount: dataset.curves.length,
        });
        setCurrentView('wellCanvas');
    };

    const handleWellInspect = (well: Well) => {
        setActiveWell(well.well_id, well.well_name);
        const datasetCount = well.datasets.length;
        const curveCount = well.datasets.reduce((total, ds) => total + ds.curves.length, 0);
        inspectProjectWell({
            wellId: well.well_id, wellName: well.well_name,
            datasetCount, curveCount,
            unitSystem: activeProject?.unit_system as 'ft' | 'm' | undefined,
        });
        setCurrentView('wellCanvas');
    };

    return { curveMetaCacheRef, handleCurveInspect, handleDatasetInspect, handleWellInspect };
}

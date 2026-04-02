import type { Well, Curve, Dataset } from '../../features/project-browser/types';
import type { InspectCurvePayload } from './types';

export async function fetchAndInspectCurve(
    curve: Curve, dataset: Dataset, well: Well, projectUnit: string,
    inspectProjectCurve: (payload: InspectCurvePayload) => void,
    curveMetaCacheRef: { current: Record<string, any[]> },
) {
    try {
        if (!curveMetaCacheRef.current[well.well_id]) {
            const { fetchBackendJson } = await import('../../lib/backendClient');
            const curves = await fetchBackendJson<any[]>(`/curves?well_id=${well.well_id}`);
            curveMetaCacheRef.current[well.well_id] = curves;
        }
        const curveMeta = curveMetaCacheRef.current[well.well_id]?.find(
            (item: any) => item.curve_id === curve.curve_id
        );
        if (curveMeta) {
            inspectProjectCurve({
                curveId: curve.curve_id, curveName: curve.name,
                unit: curveMeta.unit || (curve.curve_type === 'text' ? 'text' : projectUnit),
                wellId: well.well_id, wellName: well.well_name,
                datasetName: dataset.name,
                pointCount: curveMeta.point_count ?? curve.point_count,
                depthFrom: curveMeta.depth_from, depthTo: curveMeta.depth_to,
                minValue: curveMeta.min_value, maxValue: curveMeta.max_value,
                meanValue: curveMeta.mean_value, statsLoading: false,
                category: curveMeta.curve_type || curve.curve_type,
            });
        }
    } catch { /* ignore */ }
}

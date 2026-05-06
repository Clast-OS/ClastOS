import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient';
import type { CurveMetadata, DepthRangeResponse } from './canvasDataTypes';

export async function loadCanvasMetadata(
    wellIds: string[],
    requiredCurveIdsByWell: Record<string, string[]>,
    curveMetadataByWellRef: React.MutableRefObject<Record<string, CurveMetadata[]>>,
    wellDepthRangeByWellRef: React.MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>,
    signal: AbortSignal,
) {
    const missingWellIds: string[] = [];

    await Promise.all(wellIds.map(async (wellId) => {
        try {
            const cachedCurves = curveMetadataByWellRef.current[wellId]
            const missingCurve = (requiredCurveIdsByWell[wellId] ?? []).some((curveId) =>
                !cachedCurves?.some((curve) => curve.curve_id === curveId),
            )
            const needsCurves = !cachedCurves || missingCurve
            const needsDepth = !wellDepthRangeByWellRef.current[wellId]
            if (!needsCurves && !needsDepth) return
            const [curves, d] = await Promise.all([
                needsCurves ? fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${wellId}`, { signal }) : Promise.resolve(cachedCurves),
                needsDepth ? fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`, { signal }) : Promise.resolve(null),
            ])
            if (curves) curveMetadataByWellRef.current[wellId] = curves
            if (d) wellDepthRangeByWellRef.current[wellId] = { depthFrom: d.depth_from, depthTo: d.depth_to }
        } catch (err) {
            if (err instanceof BackendRequestError && err.status === 404) {
                missingWellIds.push(wellId);
                delete curveMetadataByWellRef.current[wellId];
                delete wellDepthRangeByWellRef.current[wellId];
            } else {
                throw err;
            }
        }
    }));

    return missingWellIds;
}

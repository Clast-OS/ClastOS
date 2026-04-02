import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient';
import type { CurveMetadata, DepthRangeResponse } from './canvasDataTypes';

export async function loadCanvasMetadata(
    wellIds: string[],
    curveMetadataByWellRef: React.MutableRefObject<Record<string, CurveMetadata[]>>,
    wellDepthRangeByWellRef: React.MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>,
    signal: AbortSignal,
) {
    const missingWellIds: string[] = [];

    await Promise.all(wellIds.map(async (wellId) => {
        try {
            if (curveMetadataByWellRef.current[wellId]) {
                if (!wellDepthRangeByWellRef.current[wellId]) {
                    const d = await fetchBackendJson<DepthRangeResponse>(
                        `/wells/${wellId}/depth-range`,
                        { signal },
                    );
                    wellDepthRangeByWellRef.current[wellId] = {
                        depthFrom: d.depth_from,
                        depthTo: d.depth_to,
                    };
                }
                return;
            }
            const [curves, d] = await Promise.all([
                fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${wellId}`, { signal }),
                fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`, { signal }),
            ]);
            curveMetadataByWellRef.current[wellId] = curves;
            wellDepthRangeByWellRef.current[wellId] = {
                depthFrom: d.depth_from,
                depthTo: d.depth_to,
            };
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

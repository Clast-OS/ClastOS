import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient';
import type { CurveData } from '../../canvas-engine/models';
import type { CanvasCurveRef, CurveDataResponse, CurveMetadata } from './canvasDataTypes';

export interface LoadCanvasCurvesResult {
    missing404: string[];
    pendingRetry: boolean;
}

export async function loadCanvasCurves(
    curveRefs: CanvasCurveRef[],
    missingWellIds: string[],
    validKeys: Set<string>,
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>,
    missingCurveIdsRef: React.MutableRefObject<Set<string>>,
    pendingReloadCurveIdsRef: React.MutableRefObject<Set<string>>,
    forceReload: boolean,
    signal: AbortSignal,
) {
    const missingWellSet = new Set(missingWellIds);
    const toLoad = curveRefs.filter(
        ({ curveId, wellId }) => !missingWellSet.has(wellId) && validKeys.has(`${wellId}:${curveId}`),
    );
    const missing404: string[] = [];
    let pendingRetry = false;

    await Promise.all(toLoad.map(async ({ curveId, deferMissingRemoval }) => {
        const pendingReload = pendingReloadCurveIdsRef.current.has(curveId);
        if (!forceReload && !pendingReload && (curveDataMapRef.current.has(curveId) || missingCurveIdsRef.current.has(curveId))) return;
        try {
            const p = await fetchBackendJson<CurveDataResponse>(
                `/curve-data/${curveId}?max_points=20000`,
                { signal },
            );
            curveDataMapRef.current.set(curveId, {
                curveId: p.curve_id,
                curveName: p.curve_name,
                unit: p.unit,
                depthFrom: p.depth_from,
                depthTo: p.depth_to,
                depth: p.depth,
                value: p.value,
                qualityFlags: p.quality_flags,
                minValue: p.min_value,
                maxValue: p.max_value,
                nullCount: p.null_count,
                pointCount: p.point_count,
            });
            pendingReloadCurveIdsRef.current.delete(curveId);
        } catch (err) {
            if (err instanceof BackendRequestError && err.status === 404) {
                if (deferMissingRemoval) {
                    // Fresh workflow user-node outputs can be listed before curve-data is ready.
                    missingCurveIdsRef.current.delete(curveId);
                    pendingReloadCurveIdsRef.current.add(curveId);
                    pendingRetry = true;
                    return;
                }
                missingCurveIdsRef.current.add(curveId);
                pendingReloadCurveIdsRef.current.delete(curveId);
                missing404.push(curveId);
            } else {
                throw err;
            }
        }
    }));

    return { missing404, pendingRetry };
}

export function buildValidKeys(
    wellIds: string[],
    missingWellIds: string[],
    curveMetadataByWellRef: React.MutableRefObject<Record<string, CurveMetadata[]>>,
) {
    const validKeys = new Set<string>();
    wellIds
        .filter((id) => !missingWellIds.includes(id))
        .forEach((wellId) => {
            (curveMetadataByWellRef.current[wellId] ?? []).forEach((c) =>
                validKeys.add(`${wellId}:${c.curve_id}`),
            );
        });
    return validKeys;
}

export function buildErrorForRemovals(
    missing404: string[],
    catalogMissing: string[],
    missingWellIds: string[],
): string | null {
    if (missing404.length > 0) return 'Removed curves that are no longer present in this project';
    if (catalogMissing.length > 0) return 'Removed stale curve references from this canvas';
    if (missingWellIds.length > 0) return 'Removed curves from wells that are no longer present in this project';
    return null;
}

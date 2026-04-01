import type { CurveData } from '../../canvas-engine/models';
import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient';
import { useCanvasStore } from '../../../stores/canvasStore';
import type { CurveDataResponse, CurveMetadata, DepthRangeResponse } from './canvasDataTypes';

interface LoadParams {
    activeCanvasId: string;
    curveRefs: Array<{ curveId: string; wellId: string }>;
    activeCanvas: { canvasId: string; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: Array<{ curveId: string; wellId: string; instanceId: string }> }> }> };
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>;
    curveMetadataByWellRef: React.MutableRefObject<Record<string, CurveMetadata[]>>;
    wellDepthRangeByWellRef: React.MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>;
    missingCurveIdsRef: React.MutableRefObject<Set<string>>;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    setError: (msg: string) => void;
    setCurveDataVersion: React.Dispatch<React.SetStateAction<number>>;
    signal: AbortSignal;
}

const removeCurvesFromCanvas = (
    canvas: LoadParams['activeCanvas'],
    curveIds: Set<string> | string[],
    remove: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void,
) => {
    const idSet = curveIds instanceof Set ? curveIds : new Set(curveIds);
    canvas.panels.forEach((panel) => panel.tracks.forEach((track) => track.curves.forEach((curve) => {
        if (idSet.has(curve.curveId)) remove(canvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
    })));
};

const removeWellsFromCanvas = (
    canvas: LoadParams['activeCanvas'],
    wellIds: Set<string>,
    remove: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void,
) => {
    canvas.panels.forEach((panel) => panel.tracks.forEach((track) => track.curves.forEach((curve) => {
        if (wellIds.has(curve.wellId)) remove(canvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
    })));
};

export async function loadCanvasData(params: LoadParams) {
    const { activeCanvas, curveRefs, curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, missingCurveIdsRef, removeCurveFromTrack, setError, setCurveDataVersion, signal } = params;
    const wellIds = [...new Set(curveRefs.map((r) => r.wellId))];
    const missingWellIds: string[] = [];

    await Promise.all(wellIds.map(async (wellId) => {
        try {
            if (curveMetadataByWellRef.current[wellId]) {
                if (!wellDepthRangeByWellRef.current[wellId]) {
                    const d = await fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`, { signal });
                    wellDepthRangeByWellRef.current[wellId] = { depthFrom: d.depth_from, depthTo: d.depth_to };
                }
                return;
            }
            const [curves, d] = await Promise.all([
                fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${wellId}`, { signal }),
                fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`, { signal }),
            ]);
            curveMetadataByWellRef.current[wellId] = curves;
            wellDepthRangeByWellRef.current[wellId] = { depthFrom: d.depth_from, depthTo: d.depth_to };
        } catch (err) {
            if (err instanceof BackendRequestError && err.status === 404) {
                missingWellIds.push(wellId);
                delete curveMetadataByWellRef.current[wellId];
                delete wellDepthRangeByWellRef.current[wellId];
            } else { throw err; }
        }
    }));

    if (missingWellIds.length > 0) removeWellsFromCanvas(activeCanvas, new Set(missingWellIds), removeCurveFromTrack);

    const validKeys = new Set<string>();
    wellIds.filter((id) => !missingWellIds.includes(id)).forEach((wellId) => {
        (curveMetadataByWellRef.current[wellId] ?? []).forEach((c) => validKeys.add(`${wellId}:${c.curve_id}`));
    });
    const catalogMissing = curveRefs.filter(({ wellId, curveId }) => !validKeys.has(`${wellId}:${curveId}`)).map((r) => r.curveId);
    if (catalogMissing.length > 0) removeCurvesFromCanvas(activeCanvas, catalogMissing, removeCurveFromTrack);

    const missingWellSet = new Set(missingWellIds);
    const toLoad = curveRefs.filter(({ curveId, wellId }) => !missingWellSet.has(wellId) && validKeys.has(`${wellId}:${curveId}`));
    const missing404: string[] = [];

    await Promise.all(toLoad.map(async ({ curveId }) => {
        if (curveDataMapRef.current.has(curveId) || missingCurveIdsRef.current.has(curveId)) return;
        try {
            const p = await fetchBackendJson<CurveDataResponse>(`/curve-data/${curveId}?max_points=20000`, { signal });
            curveDataMapRef.current.set(curveId, { curveId: p.curve_id, curveName: p.curve_name, unit: p.unit, depthFrom: p.depth_from, depthTo: p.depth_to, depth: p.depth, value: p.value, qualityFlags: p.quality_flags, minValue: p.min_value, maxValue: p.max_value, nullCount: p.null_count, pointCount: p.point_count });
        } catch (err) {
            if (err instanceof BackendRequestError && err.status === 404) { missingCurveIdsRef.current.add(curveId); missing404.push(curveId); }
            else throw err;
        }
    }));

    if (missing404.length > 0) { removeCurvesFromCanvas(activeCanvas, missing404, removeCurveFromTrack); setError('Removed curves that are no longer present in this project'); }
    else if (catalogMissing.length > 0) setError('Removed stale curve references from this canvas');
    else if (missingWellIds.length > 0) setError('Removed curves from wells that are no longer present in this project');

    if (missing404.length > 0 || catalogMissing.length > 0 || missingWellIds.length > 0) {
        void useCanvasStore.getState().saveCanvasesToDB();
    }
    setCurveDataVersion((v) => v + 1);
}

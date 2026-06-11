import type { CurveData } from '../../canvas-engine/models';
import { loadCanvasMetadata } from './loadCanvasMetadata';
import { loadCanvasCurves, buildValidKeys, buildErrorForRemovals } from './loadCanvasCurves';
import { removeCurvesById, removeWellsById } from './loadCanvasDataHelpers';
import type { CanvasCurveRef } from './canvasDataTypes';

interface LoadParams {
    activeCanvasId: string;
    curveRefs: CanvasCurveRef[];
    activeCanvas: {
        canvasId: string;
        panels: Array<{ panelId: string; tracks: Array<{ trackId: string; meta?: Record<string, unknown>; curves: Array<{ curveId: string; wellId: string; instanceId: string }> }> }>;
    };
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>;
    curveMetadataByWellRef: React.MutableRefObject<Record<string, import('./canvasDataTypes').CurveMetadata[]>>;
    wellDepthRangeByWellRef: React.MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>;
    missingCurveIdsRef: React.MutableRefObject<Set<string>>;
    pendingReloadCurveIdsRef: React.MutableRefObject<Set<string>>;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    setError: (msg: string) => void;
    setCurveDataVersion: React.Dispatch<React.SetStateAction<number>>;
    forceReload: boolean;
    signal: AbortSignal;
}

interface LoadCanvasDataResult {
    pendingRetry: boolean;
}

export function resetCanvasDataCache(
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>,
    curveMetadataByWellRef: React.MutableRefObject<Record<string, import('./canvasDataTypes').CurveMetadata[]>>,
    wellDepthRangeByWellRef: React.MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>,
    missingCurveIdsRef: React.MutableRefObject<Set<string>>,
) {
    curveDataMapRef.current = new Map();
    curveMetadataByWellRef.current = {};
    wellDepthRangeByWellRef.current = {};
    missingCurveIdsRef.current.clear();
}

export async function loadCanvasData(params: LoadParams): Promise<LoadCanvasDataResult> {
    const { activeCanvas, curveRefs, curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, missingCurveIdsRef, pendingReloadCurveIdsRef, removeCurveFromTrack, setError, setCurveDataVersion, forceReload, signal } = params;
    const wellIds = [...new Set(curveRefs.map((r) => r.wellId))];
    const requiredCurveIdsByWell = curveRefs.reduce<Record<string, string[]>>((acc, ref) => {
        acc[ref.wellId] = [...(acc[ref.wellId] ?? []), ref.curveId];
        return acc;
    }, {});
    const missingWellIds = await loadCanvasMetadata(wellIds, requiredCurveIdsByWell, curveMetadataByWellRef, wellDepthRangeByWellRef, signal);

    if (signal.aborted) return { pendingRetry: false };

    if (missingWellIds.length > 0) {
        removeWellsById(activeCanvas, new Set(missingWellIds), removeCurveFromTrack);
    }

    if (signal.aborted) return { pendingRetry: false };

    const validKeys = buildValidKeys(wellIds, missingWellIds, curveMetadataByWellRef);
    const deferredCatalogMissing = curveRefs.filter(({ wellId, curveId, deferMissingRemoval }) =>
        deferMissingRemoval && !validKeys.has(`${wellId}:${curveId}`),
    );
    deferredCatalogMissing.forEach(({ curveId }) => pendingReloadCurveIdsRef.current.add(curveId));
    const catalogMissing = curveRefs.filter(({ wellId, curveId, deferMissingRemoval }) =>
        !deferMissingRemoval && !validKeys.has(`${wellId}:${curveId}`),
    ).map((r) => r.curveId);
    if (catalogMissing.length > 0) {
        removeCurvesById(activeCanvas, catalogMissing, removeCurveFromTrack);
    }

    if (signal.aborted) return { pendingRetry: false };

    const curveLoadResult = await loadCanvasCurves(curveRefs, missingWellIds, validKeys, curveDataMapRef, missingCurveIdsRef, pendingReloadCurveIdsRef, forceReload, signal);
    const { missing404 } = curveLoadResult;

    if (signal.aborted) return { pendingRetry: false };

    if (missing404.length > 0) {
        removeCurvesById(activeCanvas, missing404, removeCurveFromTrack);
    }

    if (signal.aborted) return { pendingRetry: false };

    const errorMsg = buildErrorForRemovals(missing404, catalogMissing, missingWellIds);
    if (errorMsg) setError(errorMsg);

    setCurveDataVersion((v) => v + 1);
    return { pendingRetry: deferredCatalogMissing.length > 0 || curveLoadResult.pendingRetry };
}

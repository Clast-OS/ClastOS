import type { CurveData } from '../../canvas-engine/models';
import { useCanvasStore } from '../../../stores/canvasStore';
import { loadCanvasMetadata } from './loadCanvasMetadata';
import { loadCanvasCurves, buildValidKeys, buildErrorForRemovals } from './loadCanvasCurves';
import { removeCurvesById, removeWellsById } from './loadCanvasDataHelpers';

interface LoadParams {
    activeCanvasId: string;
    curveRefs: Array<{ curveId: string; wellId: string }>;
    activeCanvas: {
        canvasId: string;
        panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: Array<{ curveId: string; wellId: string; instanceId: string }> }> }>;
    };
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>;
    curveMetadataByWellRef: React.MutableRefObject<Record<string, import('./canvasDataTypes').CurveMetadata[]>>;
    wellDepthRangeByWellRef: React.MutableRefObject<Record<string, { depthFrom: number; depthTo: number }>>;
    missingCurveIdsRef: React.MutableRefObject<Set<string>>;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
    setError: (msg: string) => void;
    setCurveDataVersion: React.Dispatch<React.SetStateAction<number>>;
    signal: AbortSignal;
}

export async function loadCanvasData(params: LoadParams) {
    const { activeCanvas, curveRefs, curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, missingCurveIdsRef, removeCurveFromTrack, setError, setCurveDataVersion, signal } = params;

    const wellIds = [...new Set(curveRefs.map((r) => r.wellId))];
    const missingWellIds = await loadCanvasMetadata(wellIds, curveMetadataByWellRef, wellDepthRangeByWellRef, signal);

    if (missingWellIds.length > 0) {
        removeWellsById(activeCanvas, new Set(missingWellIds), removeCurveFromTrack);
    }

    const validKeys = buildValidKeys(wellIds, missingWellIds, curveMetadataByWellRef);
    const catalogMissing = curveRefs.filter(({ wellId, curveId }) => !validKeys.has(`${wellId}:${curveId}`)).map((r) => r.curveId);
    if (catalogMissing.length > 0) {
        removeCurvesById(activeCanvas, catalogMissing, removeCurveFromTrack);
    }

    const missing404 = await loadCanvasCurves(curveRefs, missingWellIds, validKeys, curveDataMapRef, missingCurveIdsRef, signal);

    if (missing404.length > 0) {
        removeCurvesById(activeCanvas, missing404, removeCurveFromTrack);
    }

    const errorMsg = buildErrorForRemovals(missing404, catalogMissing, missingWellIds);
    if (errorMsg) setError(errorMsg);

    if (missing404.length > 0 || catalogMissing.length > 0 || missingWellIds.length > 0) {
        void useCanvasStore.getState().saveCanvasesToDB();
    }
    setCurveDataVersion((v) => v + 1);
}

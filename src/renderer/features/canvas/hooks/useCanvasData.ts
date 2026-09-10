import { useEffect, useMemo, useRef, useState } from 'react';
import type { CurveData } from '../../canvas-engine/models';
import type { CanvasCurveRef, CurveMetadata, UseCanvasDataParams } from './canvasDataTypes';
import { loadCanvasData, resetCanvasDataCache } from './loadCanvasData';
import { CANVAS_PREVIEW_CURVE_DATA_EVENT, getCanvasPreviewCurveData } from '../canvasPreviewCurveData';

const USER_NODE_OUTPUT_BINDING_META_KEY = 'userNodeWellCanvasOutputBinding';
const USER_NODE_OUTPUT_RETRY_DELAY_MS = 350;

export function useCanvasData({ activeCanvasId, activeCanvas, currentProjectPath, removeCurveFromTrack }: UseCanvasDataParams) {
    const curveDataMapRef = useRef<Map<string, CurveData>>(new Map());
    const curveMetadataByWellRef = useRef<Record<string, CurveMetadata[]>>({});
    const wellDepthRangeByWellRef = useRef<Record<string, { depthFrom: number; depthTo: number }>>({});
    const missingCurveIdsRef = useRef<Set<string>>(new Set());
    const pendingReloadCurveIdsRef = useRef<Set<string>>(new Set());
    const forceReloadRef = useRef(false);
    const projectPathRef = useRef(currentProjectPath);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [curveDataVersion, setCurveDataVersion] = useState(0);
    const [reloadToken, setReloadToken] = useState(0);
    const retryTimerRef = useRef<number | null>(null);

    useEffect(() => {
        const applyPreviewCurve = (curveData: CurveData) => {
            if (!curveData.curveId) return;
            if (isSameCurveData(curveDataMapRef.current.get(curveData.curveId), curveData)) return;
            curveDataMapRef.current.set(curveData.curveId, curveData);
            missingCurveIdsRef.current.delete(curveData.curveId);
            pendingReloadCurveIdsRef.current.delete(curveData.curveId);
            setCurveDataVersion((v) => v + 1);
        };
        const remap = (event: Event) => Array.isArray((event as CustomEvent).detail?.replacedCurves) && (event as CustomEvent).detail.replacedCurves.forEach((item: Record<string, unknown>) => {
            const curveId = typeof item.curve_id === 'string' ? item.curve_id : null, replacedId = typeof item.replaced_curve_id === 'string' ? item.replaced_curve_id : null, prev = replacedId ? curveDataMapRef.current.get(replacedId) : null;
            if (!curveId || !replacedId) return;
            if (prev) {
                curveDataMapRef.current.set(curveId, { ...prev, curveId, curveName: typeof item.curve_name === 'string' ? item.curve_name : prev.curveName });
            }
            missingCurveIdsRef.current.delete(curveId);
            pendingReloadCurveIdsRef.current.add(curveId);
            setCurveDataVersion((v) => v + 1);
            setReloadToken((v) => v + 1);
        });
        const preview = (event: Event) => {
            const detail = (event as CustomEvent).detail;
            if (detail && typeof detail.curveId === 'string') applyPreviewCurve(detail as CurveData);
        };
        const reset = () => {
            forceReloadRef.current = true;
            curveMetadataByWellRef.current = {};
            wellDepthRangeByWellRef.current = {};
            missingCurveIdsRef.current.clear();
            pendingReloadCurveIdsRef.current.clear();
            setError(null);
            setReloadToken((v) => v + 1);
        };
        window.addEventListener('clastos:curve-remapped', remap);
        window.addEventListener(CANVAS_PREVIEW_CURVE_DATA_EVENT, preview);
        window.addEventListener('clastos:well-loaded', reset);
        return () => {
            window.removeEventListener('clastos:curve-remapped', remap);
            window.removeEventListener(CANVAS_PREVIEW_CURVE_DATA_EVENT, preview);
            window.removeEventListener('clastos:well-loaded', reset);
            if (retryTimerRef.current !== null) {
                window.clearTimeout(retryTimerRef.current);
                retryTimerRef.current = null;
            }
        };
    }, []);

    const requiredCurveRefs = useMemo(() => {
        if (!activeCanvas) return [] as CanvasCurveRef[];
        const refs = new Map<string, CanvasCurveRef>();
        activeCanvas.panels.forEach((p) => p.tracks.forEach((t) => {
            const deferMissingRemoval = Boolean(t.meta?.[USER_NODE_OUTPUT_BINDING_META_KEY]);
            t.curves.forEach((c) => {
                const previous = refs.get(c.curveId);
                refs.set(c.curveId, {
                    curveId: c.curveId,
                    wellId: c.wellId,
                    deferMissingRemoval: Boolean(previous?.deferMissingRemoval || deferMissingRemoval),
                });
            });
        }));
        return Array.from(refs.values()).sort((a, b) => a.curveId.localeCompare(b.curveId));
    }, [activeCanvas]);
    const requiredCurveKey = useMemo(() => requiredCurveRefs.map((r) => `${r.wellId}:${r.curveId}:${r.deferMissingRemoval ? 'retry' : 'strict'}`).join('|'), [requiredCurveRefs]);
    const canvasCurveFingerprint = useMemo(() => activeCanvas ? activeCanvas.panels.flatMap((p) => p.tracks.flatMap((t) => t.curves.map((c) => `${c.instanceId}:${c.curveId}`))).sort().join('|') : '', [activeCanvas]);

    useEffect(() => {
        if (projectPathRef.current === currentProjectPath) return;
        projectPathRef.current = currentProjectPath;
        if (retryTimerRef.current !== null) {
            window.clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
        }
        resetCanvasDataCache(curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, missingCurveIdsRef);
        pendingReloadCurveIdsRef.current.clear();
        setLoading(false); setError(null); setReloadToken((v) => v + 1);
    }, [currentProjectPath]);

    useEffect(() => {
        if (!activeCanvasId || !activeCanvas) return;
        if (requiredCurveRefs.length === 0) {
            if (retryTimerRef.current !== null) {
                window.clearTimeout(retryTimerRef.current);
                retryTimerRef.current = null;
            }
            curveDataMapRef.current = new Map();
            missingCurveIdsRef.current.clear();
            pendingReloadCurveIdsRef.current.clear();
            setCurveDataVersion((v) => v + 1);
            return;
        }
        const forceReload = forceReloadRef.current;
        forceReloadRef.current = false;
        const controller = new AbortController();
        const hydratedPreviewData = hydratePreviewCurveData(requiredCurveRefs, curveDataMapRef, missingCurveIdsRef, pendingReloadCurveIdsRef);
        if (hydratedPreviewData) setCurveDataVersion((v) => v + 1);
        const showLoading = forceReload || requiredCurveRefs.some(({ curveId }) => !curveDataMapRef.current.has(curveId));
        if (showLoading) { setLoading(true); setError(null); }
        loadCanvasData({ activeCanvasId, curveRefs: requiredCurveRefs, activeCanvas, curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, missingCurveIdsRef, pendingReloadCurveIdsRef, removeCurveFromTrack, setError, setCurveDataVersion, forceReload, signal: controller.signal })
            .then((result) => {
                if (!result.pendingRetry || controller.signal.aborted) return;
                if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
                retryTimerRef.current = window.setTimeout(() => {
                    retryTimerRef.current = null;
                    setReloadToken((v) => v + 1);
                }, USER_NODE_OUTPUT_RETRY_DELAY_MS);
            })
            .catch((err: unknown) => {
                if (err instanceof Error && err.name === 'AbortError') return;
                setError(err instanceof Error ? err.message : 'Failed to load Well Canvas data');
            })
            .finally(() => { if (showLoading) setLoading(false); });
        return () => controller.abort();
    }, [activeCanvasId, activeCanvas, requiredCurveKey, canvasCurveFingerprint, reloadToken]);

    return { curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion };
}

function hydratePreviewCurveData(
    curveRefs: CanvasCurveRef[],
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>,
    missingCurveIdsRef: React.MutableRefObject<Set<string>>,
    pendingReloadCurveIdsRef: React.MutableRefObject<Set<string>>,
) {
    let changed = false;
    curveRefs.forEach(({ curveId }) => {
        const preview = getCanvasPreviewCurveData(curveId);
        if (!preview) return;
        if (isSameCurveData(curveDataMapRef.current.get(curveId), preview)) return;
        curveDataMapRef.current.set(curveId, preview);
        missingCurveIdsRef.current.delete(curveId);
        pendingReloadCurveIdsRef.current.delete(curveId);
        changed = true;
    });
    return changed;
}

function isSameCurveData(left: CurveData | undefined, right: CurveData) {
    if (!left) return false;
    return left.curveId === right.curveId
        && left.curveName === right.curveName
        && left.unit === right.unit
        && left.depthFrom === right.depthFrom
        && left.depthTo === right.depthTo
        && left.minValue === right.minValue
        && left.maxValue === right.maxValue
        && left.nullCount === right.nullCount
        && left.pointCount === right.pointCount
        && numberArraysEqual(left.depth, right.depth)
        && nullableNumberArraysEqual(left.value, right.value)
        && numberArraysEqual(left.qualityFlags, right.qualityFlags);
}

function numberArraysEqual(left: number[] | undefined, right: number[] | undefined) {
    if (left === right) return true;
    if (!left || !right || left.length !== right.length) return false;
    return left.every((value, index) => value === right[index]);
}

function nullableNumberArraysEqual(left: Array<number | null>, right: Array<number | null>) {
    if (left === right) return true;
    if (left.length !== right.length) return false;
    return left.every((value, index) => value === right[index]);
}

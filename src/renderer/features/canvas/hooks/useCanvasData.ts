import { useEffect, useMemo, useRef, useState } from 'react';
import type { CurveData } from '../../canvas-engine/models';
import type { CurveMetadata, UseCanvasDataParams } from './canvasDataTypes';
import { loadCanvasData, resetCanvasDataCache } from './loadCanvasData';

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

    useEffect(() => {
        const remap = (event: Event) => Array.isArray((event as CustomEvent).detail?.replacedCurves) && (event as CustomEvent).detail.replacedCurves.forEach((item: Record<string, unknown>) => {
            const curveId = typeof item.curve_id === 'string' ? item.curve_id : null, replacedId = typeof item.replaced_curve_id === 'string' ? item.replaced_curve_id : null, prev = replacedId ? curveDataMapRef.current.get(replacedId) : null;
            if (!curveId || !replacedId) return;
            if (prev) {
                curveDataMapRef.current.set(curveId, { ...prev, curveId, curveName: typeof item.curve_name === 'string' ? item.curve_name : prev.curveName });
            }
            missingCurveIdsRef.current.delete(curveId);
            pendingReloadCurveIdsRef.current.add(curveId);
            forceReloadRef.current = true;
            setCurveDataVersion((v) => v + 1);
            setReloadToken((v) => v + 1);
        });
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
        window.addEventListener('clastos:well-loaded', reset);
        return () => { window.removeEventListener('clastos:curve-remapped', remap); window.removeEventListener('clastos:well-loaded', reset); };
    }, []);

    const requiredCurveRefs = useMemo(() => {
        if (!activeCanvas) return [] as Array<{ curveId: string; wellId: string }>;
        const refs = new Map<string, { curveId: string; wellId: string }>();
        activeCanvas.panels.forEach((p) => p.tracks.forEach((t) => t.curves.forEach((c) => refs.set(c.curveId, { curveId: c.curveId, wellId: c.wellId }))));
        return Array.from(refs.values()).sort((a, b) => a.curveId.localeCompare(b.curveId));
    }, [activeCanvas]);
    const requiredCurveKey = useMemo(() => requiredCurveRefs.map((r) => `${r.wellId}:${r.curveId}`).join('|'), [requiredCurveRefs]);
    const canvasCurveFingerprint = useMemo(() => activeCanvas ? activeCanvas.panels.flatMap((p) => p.tracks.flatMap((t) => t.curves.map((c) => `${c.instanceId}:${c.curveId}`))).sort().join('|') : '', [activeCanvas]);

    useEffect(() => {
        if (projectPathRef.current === currentProjectPath) return;
        projectPathRef.current = currentProjectPath;
        resetCanvasDataCache(curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, missingCurveIdsRef);
        pendingReloadCurveIdsRef.current.clear();
        setLoading(false); setError(null); setReloadToken((v) => v + 1);
    }, [currentProjectPath]);

    useEffect(() => {
        if (!activeCanvasId || !activeCanvas) return;
        if (requiredCurveRefs.length === 0) {
            curveDataMapRef.current = new Map();
            missingCurveIdsRef.current.clear();
            pendingReloadCurveIdsRef.current.clear();
            setCurveDataVersion((v) => v + 1);
            return;
        }
        const forceReload = forceReloadRef.current;
        forceReloadRef.current = false;
        const needsNetwork = forceReload || requiredCurveRefs.some(({ curveId }) => !curveDataMapRef.current.has(curveId));
        const controller = new AbortController();
        if (needsNetwork) { setLoading(true); setError(null); }
        loadCanvasData({ activeCanvasId, curveRefs: requiredCurveRefs, activeCanvas, curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, missingCurveIdsRef, pendingReloadCurveIdsRef, removeCurveFromTrack, setError, setCurveDataVersion, forceReload, signal: controller.signal })
            .catch((err: unknown) => {
                if (err instanceof Error && err.name === 'AbortError') return;
                setError(err instanceof Error ? err.message : 'Failed to load Well Canvas data');
            })
            .finally(() => { if (needsNetwork) setLoading(false); });
        return () => controller.abort();
    }, [activeCanvasId, activeCanvas, requiredCurveKey, canvasCurveFingerprint, reloadToken]);

    return { curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion };
}

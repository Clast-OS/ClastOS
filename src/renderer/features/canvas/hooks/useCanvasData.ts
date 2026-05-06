import { useEffect, useMemo, useRef, useState } from 'react';
import type { CurveData } from '../../canvas-engine/models';
import type { CurveMetadata, UseCanvasDataParams } from './canvasDataTypes';
import { loadCanvasData } from './loadCanvasData';

export function useCanvasData({ activeCanvasId, activeCanvas, currentProjectPath, removeCurveFromTrack }: UseCanvasDataParams) {
    const curveDataMapRef = useRef<Map<string, CurveData>>(new Map());
    const curveMetadataByWellRef = useRef<Record<string, CurveMetadata[]>>({});
    const wellDepthRangeByWellRef = useRef<Record<string, { depthFrom: number; depthTo: number }>>({});
    const missingCurveIdsRef = useRef<Set<string>>(new Set());
    const activeCanvasRef = useRef(activeCanvas);
    activeCanvasRef.current = activeCanvas;
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [curveDataVersion, setCurveDataVersion] = useState(0);

    // Force canvas refresh when wells are reloaded
    useEffect(() => {
        const handler = () => setCurveDataVersion((v) => v + 1);
        window.addEventListener('clastos:well-loaded', handler);
        return () => window.removeEventListener('clastos:well-loaded', handler);
    }, []);

    const requiredCurveRefs = useMemo(() => {
        if (!activeCanvas) return [] as Array<{ curveId: string; wellId: string }>;
        const refs = new Map<string, { curveId: string; wellId: string }>();
        activeCanvas.panels.forEach((panel) => panel.tracks.forEach((track) => track.curves.forEach((curve) => {
            refs.set(curve.curveId, { curveId: curve.curveId, wellId: curve.wellId });
        })));
        return Array.from(refs.values()).sort((a, b) => a.curveId.localeCompare(b.curveId));
    }, [activeCanvas]);

    const requiredCurveKey = useMemo(() => requiredCurveRefs.map((r) => `${r.wellId}:${r.curveId}`).join('|'), [requiredCurveRefs]);

    const canvasCurveFingerprint = useMemo(() => {
        if (!activeCanvas) return '';
        const ids: string[] = [];
        activeCanvas.panels.forEach((p) => p.tracks.forEach((t) => t.curves.forEach((c) => ids.push(`${c.instanceId}:${c.curveId}`))));
        return ids.sort().join('|');
    }, [activeCanvas]);

    useEffect(() => {
        curveDataMapRef.current = new Map();
        curveMetadataByWellRef.current = {};
        wellDepthRangeByWellRef.current = {};
        missingCurveIdsRef.current.clear();
        setCurveDataVersion((v) => v + 1);
        setLoading(false);
        setError(null);
    }, [currentProjectPath]);

    useEffect(() => {
        const doc = activeCanvasRef.current;
        if (!activeCanvasId || !doc) return;
        if (requiredCurveRefs.length === 0) {
            curveDataMapRef.current = new Map();
            missingCurveIdsRef.current.clear();
            setCurveDataVersion((v) => v + 1);
            return;
        }
        const needsNetwork = requiredCurveRefs.some(({ curveId }) => !curveDataMapRef.current.has(curveId));
        const controller = new AbortController();
        if (needsNetwork) {
            setLoading(true);
            setError(null);
        }
        loadCanvasData({
            activeCanvasId,
            curveRefs: requiredCurveRefs,
            activeCanvas: doc,
            curveDataMapRef,
            curveMetadataByWellRef,
            wellDepthRangeByWellRef,
            missingCurveIdsRef,
            removeCurveFromTrack,
            setError,
            setCurveDataVersion,
            signal: controller.signal,
        }).catch((err: unknown) => {
            if (err instanceof Error && err.name === 'AbortError') return;
            setError(err instanceof Error ? err.message : 'Failed to load Well Canvas data');
        }).finally(() => { if (needsNetwork) setLoading(false); });
        return () => controller.abort();
    }, [activeCanvasId, requiredCurveKey, canvasCurveFingerprint]);

    return { curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion };
}

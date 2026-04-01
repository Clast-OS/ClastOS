import { useEffect, useMemo, useRef, useState } from 'react';
import type { CurveData } from '../../canvas-engine/models';
import type { CurveMetadata, UseCanvasDataParams } from './canvasDataTypes';
import { loadCanvasData } from './loadCanvasData';

export function useCanvasData({ activeCanvasId, activeCanvas, currentProjectPath, removeCurveFromTrack }: UseCanvasDataParams) {
    const curveDataMapRef = useRef<Map<string, CurveData>>(new Map());
    const curveMetadataByWellRef = useRef<Record<string, CurveMetadata[]>>({});
    const wellDepthRangeByWellRef = useRef<Record<string, { depthFrom: number; depthTo: number }>>({});
    const requiredCurveRefsRef = useRef<Array<{ curveId: string; wellId: string }>>([]);
    const missingCurveIdsRef = useRef<Set<string>>(new Set());
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [curveDataVersion, setCurveDataVersion] = useState(0);

    const requiredCurveRefs = useMemo(() => {
        if (!activeCanvas) return [] as Array<{ curveId: string; wellId: string }>;
        const refs = new Map<string, { curveId: string; wellId: string }>();
        activeCanvas.panels.forEach((panel) => panel.tracks.forEach((track) => track.curves.forEach((curve) => {
            refs.set(curve.curveId, { curveId: curve.curveId, wellId: curve.wellId });
        })));
        return Array.from(refs.values()).sort((a, b) => a.curveId.localeCompare(b.curveId));
    }, [activeCanvas]);

    const requiredCurveKey = useMemo(
        () => requiredCurveRefs.map((r) => `${r.wellId}:${r.curveId}`).join('|'),
        [requiredCurveRefs],
    );

    useEffect(() => { requiredCurveRefsRef.current = requiredCurveRefs; }, [requiredCurveKey, requiredCurveRefs]);

    useEffect(() => {
        curveDataMapRef.current = new Map();
        curveMetadataByWellRef.current = {};
        wellDepthRangeByWellRef.current = {};
        requiredCurveRefsRef.current = [];
        missingCurveIdsRef.current.clear();
        setCurveDataVersion((v) => v + 1);
        setLoading(false);
        setError(null);
    }, [currentProjectPath]);

    useEffect(() => {
        if (!activeCanvasId) return;
        if (requiredCurveRefsRef.current.length === 0) {
            curveDataMapRef.current = new Map();
            missingCurveIdsRef.current.clear();
            setCurveDataVersion((v) => v + 1);
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        loadCanvasData({
            activeCanvasId,
            curveRefs: requiredCurveRefsRef.current,
            activeCanvas: activeCanvas!,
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
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [activeCanvasId, requiredCurveKey]);

    return { curveDataMapRef, curveMetadataByWellRef, wellDepthRangeByWellRef, loading, error, setError, curveDataVersion };
}

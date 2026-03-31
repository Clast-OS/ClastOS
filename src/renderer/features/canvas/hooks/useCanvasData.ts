import { useEffect, useMemo, useRef, useState } from 'react';
import type { CanvasDocument, CurveData } from '../../canvas-engine/models';
import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient';

interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    dataset_name: string;
    point_count: number;
    depth_from: number;
    depth_to: number;
    display_defaults?: {
        color_hex: string;
        scale_min: number | null;
        scale_max: number | null;
        scale_type: 'linear' | 'log';
        scale_reversed: boolean;
    };
}

interface CurveDataResponse {
    curve_id: string;
    curve_name: string;
    unit: string;
    depth_from: number;
    depth_to: number;
    depth: number[];
    value: Array<number | null>;
    quality_flags: number[];
    point_count: number;
    min_value: number | null;
    max_value: number | null;
    null_count: number;
}

interface DepthRangeResponse {
    depth_from: number;
    depth_to: number;
}

interface UseCanvasDataParams {
    activeCanvasId: string | null;
    activeCanvas: CanvasDocument | null;
    currentProjectPath: string | null;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
}

export function useCanvasData({
    activeCanvasId,
    activeCanvas,
    currentProjectPath,
    removeCurveFromTrack,
}: UseCanvasDataParams) {
    const curveDataMapRef = useRef<Map<string, CurveData>>(new Map());
    const curveMetadataByWellRef = useRef<Record<string, CurveMetadata[]>>({});
    const wellDepthRangeByWellRef = useRef<Record<string, { depthFrom: number; depthTo: number }>>({});
    const requiredCurveRefsRef = useRef<Array<{ curveId: string; wellId: string }>>([]);
    const missingCurveIdsRef = useRef<Set<string>>(new Set());
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [curveDataVersion, setCurveDataVersion] = useState(0);

    const requiredCurveRefs = useMemo(() => {
        if (!activeCanvas) {
            return [] as Array<{ curveId: string; wellId: string }>;
        }

        const refs = new Map<string, { curveId: string; wellId: string }>();
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    refs.set(curve.curveId, { curveId: curve.curveId, wellId: curve.wellId });
                });
            });
        });

        return Array.from(refs.values()).sort((left, right) => left.curveId.localeCompare(right.curveId));
    }, [activeCanvas]);

    const requiredCurveKey = useMemo(
        () => requiredCurveRefs.map((ref) => `${ref.wellId}:${ref.curveId}`).join('|'),
        [requiredCurveRefs],
    );

    useEffect(() => {
        requiredCurveRefsRef.current = requiredCurveRefs;
    }, [requiredCurveKey, requiredCurveRefs]);

    // Reset all data caches when project changes
    useEffect(() => {
        curveDataMapRef.current = new Map();
        curveMetadataByWellRef.current = {};
        wellDepthRangeByWellRef.current = {};
        requiredCurveRefsRef.current = [];
        missingCurveIdsRef.current.clear();
        setCurveDataVersion((version) => version + 1);
        setLoading(false);
        setError(null);
    }, [currentProjectPath]);

    const removeMissingCurvesFromCanvas = (missingCurveIds: string[]) => {
        if (!activeCanvas || missingCurveIds.length === 0) {
            return;
        }

        const missingCurveIdSet = new Set(missingCurveIds);
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (missingCurveIdSet.has(curve.curveId)) {
                        removeCurveFromTrack(activeCanvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
                    }
                });
            });
        });
    };

    const removeMissingWellsFromCanvas = (missingWellIds: string[]) => {
        if (!activeCanvas || missingWellIds.length === 0) {
            return;
        }

        const missingWellIdSet = new Set(missingWellIds);
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (missingWellIdSet.has(curve.wellId)) {
                        removeCurveFromTrack(activeCanvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
                    }
                });
            });
        });
    };

    // Main data loading effect
    useEffect(() => {
        if (!activeCanvasId) {
            return;
        }

        if (requiredCurveRefsRef.current.length === 0) {
            curveDataMapRef.current = new Map();
            missingCurveIdsRef.current.clear();
            setCurveDataVersion((version) => version + 1);
            return;
        }

        const controller = new AbortController();
        const signal = controller.signal;

        const loadCurveData = async () => {
            setLoading(true);
            setError(null);

            try {
                const curveRefs = requiredCurveRefsRef.current;
                const wellIds = [...new Set(curveRefs.map((curve) => curve.wellId))];
                const missingWellIds: string[] = [];
                await Promise.all(wellIds.map(async (wellId) => {
                    try {
                        if (curveMetadataByWellRef.current[wellId]) {
                            if (!wellDepthRangeByWellRef.current[wellId]) {
                                const depthPayload = await fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`, { signal });
                                wellDepthRangeByWellRef.current[wellId] = {
                                    depthFrom: depthPayload.depth_from,
                                    depthTo: depthPayload.depth_to,
                                };
                            }
                            return;
                        }

                        const [curvesPayload, depthPayload] = await Promise.all([
                            fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${wellId}`, { signal }),
                            fetchBackendJson<DepthRangeResponse>(`/wells/${wellId}/depth-range`, { signal }),
                        ]);

                        curveMetadataByWellRef.current[wellId] = curvesPayload;
                        wellDepthRangeByWellRef.current[wellId] = {
                            depthFrom: depthPayload.depth_from,
                            depthTo: depthPayload.depth_to,
                        };
                    } catch (error) {
                        if (error instanceof BackendRequestError && error.status === 404) {
                            missingWellIds.push(wellId);
                            delete curveMetadataByWellRef.current[wellId];
                            delete wellDepthRangeByWellRef.current[wellId];
                            return;
                        }
                        throw error;
                    }
                }));

                if (missingWellIds.length > 0) {
                    removeMissingWellsFromCanvas(missingWellIds);
                }

                const validCurveKeys = new Set<string>();
                wellIds.forEach((wellId) => {
                    if (missingWellIds.includes(wellId)) {
                        return;
                    }

                    const curves = curveMetadataByWellRef.current[wellId] ?? [];
                    curves.forEach((curve) => {
                        validCurveKeys.add(`${wellId}:${curve.curve_id}`);
                    });
                });

                const catalogMissingCurveIds = curveRefs
                    .filter(({ wellId, curveId }) => !validCurveKeys.has(`${wellId}:${curveId}`))
                    .map((ref) => ref.curveId);
                if (catalogMissingCurveIds.length > 0) {
                    removeMissingCurvesFromCanvas(catalogMissingCurveIds);
                }

                const missingCurveIds: string[] = [];
                const missingWellIdSet = new Set(missingWellIds);
                const curveRefsToLoad = curveRefs.filter(
                    ({ curveId, wellId }) => !missingWellIdSet.has(wellId) && validCurveKeys.has(`${wellId}:${curveId}`),
                );

                await Promise.all(curveRefsToLoad.map(async ({ curveId }) => {
                    if (curveDataMapRef.current.has(curveId) || missingCurveIdsRef.current.has(curveId)) {
                        return;
                    }

                    let payload: CurveDataResponse;
                    try {
                        payload = await fetchBackendJson<CurveDataResponse>(`/curve-data/${curveId}?max_points=20000`, { signal });
                    } catch (error) {
                        if (error instanceof BackendRequestError && error.status === 404) {
                            missingCurveIdsRef.current.add(curveId);
                            missingCurveIds.push(curveId);
                            return;
                        }
                        throw error;
                    }

                    curveDataMapRef.current.set(curveId, {
                        curveId: payload.curve_id,
                        curveName: payload.curve_name,
                        unit: payload.unit,
                        depthFrom: payload.depth_from,
                        depthTo: payload.depth_to,
                        depth: payload.depth,
                        value: payload.value,
                        qualityFlags: payload.quality_flags,
                        minValue: payload.min_value,
                        maxValue: payload.max_value,
                        nullCount: payload.null_count,
                        pointCount: payload.point_count,
                    });
                }));

                if (missingCurveIds.length > 0) {
                    removeMissingCurvesFromCanvas(missingCurveIds);
                    setError('Removed curves that are no longer present in this project');
                } else if (catalogMissingCurveIds.length > 0) {
                    setError('Removed stale curve references from this canvas');
                } else if (missingWellIds.length > 0) {
                    setError('Removed curves from wells that are no longer present in this project');
                }

                setCurveDataVersion((version) => version + 1);
            } catch (err: unknown) {
                if (err instanceof Error && err.name === 'AbortError') return;
                setError(err instanceof Error ? err.message : 'Failed to load Well Canvas data');
            } finally {
                if (!signal.aborted) setLoading(false);
            }
        };

        void loadCurveData();
        return () => controller.abort();
    }, [activeCanvasId, requiredCurveKey]);

    return {
        curveDataMapRef,
        curveMetadataByWellRef,
        wellDepthRangeByWellRef,
        loading,
        error,
        setError,
        curveDataVersion,
    };
}

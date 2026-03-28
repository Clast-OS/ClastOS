import { useMemo } from 'react';
import { findNearestDepth } from '../../canvas-engine/viewportUtils';
import type { CanvasDocument, CurveOnTrack } from '../../canvas-engine/models';
import { DEPTH_TRACK_WIDTH } from '../../canvas-engine/DepthTrack';
import type React from 'react';
import type { CurveData } from '../../canvas-engine/models';

export interface TrackLayoutItem {
    panelId: string;
    trackId: string;
    x: number;
    width: number;
}

export interface TrackLayout {
    items: TrackLayoutItem[];
    totalWidth: number;
}

interface UseCanvasSelectorsParams {
    activeCanvas: CanvasDocument | null;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    canvases: CanvasDocument[];
    cursorDepth: number | null;
    crosshairEnabled: boolean;
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>;
    curveDataVersion: number;
}

export function useCanvasSelectors(params: UseCanvasSelectorsParams) {
    const {
        activeCanvas,
        selectedTrackId,
        selectedCurveInstanceId,
        selectedCurveInstanceIds,
        canvases,
        cursorDepth,
        crosshairEnabled,
        curveDataMapRef,
        curveDataVersion,
    } = params;

    const trackLayout = useMemo<TrackLayout>(() => {
        const items: TrackLayoutItem[] = [];
        let currentX = DEPTH_TRACK_WIDTH;
        if (activeCanvas) {
            activeCanvas.panels.forEach((panel) => {
                panel.tracks.forEach((track) => {
                    items.push({ panelId: panel.panelId, trackId: track.trackId, x: currentX, width: track.width });
                    currentX += track.width;
                });
            });
        }
        return { items, totalWidth: currentX };
    }, [activeCanvas]);

    const selectedTrack = useMemo(() => {
        if (!activeCanvas || !selectedTrackId) return null;
        for (const panel of activeCanvas.panels) {
            const track = panel.tracks.find((t) => t.trackId === selectedTrackId);
            if (track) return track;
        }
        return null;
    }, [activeCanvas, selectedTrackId]);

    const selectedTrackContext = useMemo(() => {
        if (!activeCanvas || !selectedTrackId) return null;
        for (const panel of activeCanvas.panels) {
            const index = panel.tracks.findIndex((t) => t.trackId === selectedTrackId);
            if (index >= 0) return { panelId: panel.panelId, index, track: panel.tracks[index] };
        }
        return null;
    }, [activeCanvas, selectedTrackId]);

    const selectedCurveContext = useMemo(() => {
        if (!activeCanvas || !selectedCurveInstanceId) return null;
        for (const panel of activeCanvas.panels) {
            for (const track of panel.tracks) {
                const curve = track.curves.find((c) => c.instanceId === selectedCurveInstanceId);
                if (curve) return { panelId: panel.panelId, track, curve };
            }
        }
        return null;
    }, [activeCanvas, selectedCurveInstanceId]);

    const selectedCurveContexts = useMemo(() => {
        if (!activeCanvas || selectedCurveInstanceIds.length === 0) {
            return [] as Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>;
        }
        const contexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> = [];
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (selectedCurveInstanceIds.includes(curve.instanceId)) {
                        contexts.push({ panelId: panel.panelId, trackId: track.trackId, curve });
                    }
                });
            });
        });
        return contexts;
    }, [activeCanvas, selectedCurveInstanceIds]);

    const selectedCurvePairForBetween = useMemo(() => {
        if (selectedCurveContexts.length < 2) return null;
        const grouped = new Map<string, Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>>();
        selectedCurveContexts.forEach((ctx) => {
            const key = `${ctx.panelId}:${ctx.trackId}`;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key)?.push(ctx);
        });
        for (const group of grouped.values()) {
            if (group.length >= 2) return group.slice(0, 2);
        }
        return null;
    }, [selectedCurveContexts]);

    const nextCanvasName = useMemo(() => {
        const usedIndexes = canvases
            .map((c) => { const m = c.name.match(/^Well Canvas (\d+)$/); return m ? Number.parseInt(m[1], 10) : 0; })
            .filter((i) => i > 0);
        const nextIndex = usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 1;
        return `Well Canvas ${nextIndex}`;
    }, [canvases]);

    const tooltipValues = useMemo(() => {
        if (!activeCanvas || cursorDepth === null || !crosshairEnabled) return [];
        const values: Array<{ instanceId: string; curveName: string; value: number | null; unit?: string; color: string }> = [];
        const seenCurves = new Set<string>();
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (!curve.visible || seenCurves.has(curve.curveId)) return;
                    const data = curveDataMapRef.current.get(curve.curveId);
                    if (!data || data.depth.length === 0) return;
                    const index = findNearestDepth(data.depth, cursorDepth);
                    seenCurves.add(curve.curveId);
                    values.push({
                        instanceId: curve.instanceId,
                        curveName: curve.curveName,
                        value: index >= 0 ? data.value[index] ?? null : null,
                        unit: curve.unit ?? data.unit,
                        color: curve.color,
                    });
                });
            });
        });
        return values;
        // curveDataVersion is intentionally included to recompute when curve data changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeCanvas, cursorDepth, curveDataVersion, crosshairEnabled]);

    return {
        trackLayout,
        selectedTrack,
        selectedTrackContext,
        selectedCurveContext,
        selectedCurveContexts,
        selectedCurvePairForBetween,
        nextCanvasName,
        tooltipValues,
    };
}

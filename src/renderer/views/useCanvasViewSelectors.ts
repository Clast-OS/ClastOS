import { useMemo } from 'react';
import type { CurveOnTrack } from '../features/canvas-engine/models';
import { DEPTH_TRACK_WIDTH } from '../features/canvas-engine/DepthTrack';
import { findNearestDepth } from '../features/canvas-engine/viewportUtils';

export interface TrackLayoutItem { panelId: string; trackId: string; x: number; width: number; }

interface CanvasWithPanels {
    panels: Array<{
        panelId: string;
        tracks: Array<{
            trackId: string;
            width: number;
            curves: CurveOnTrack[];
        }>;
    }>;
}

export function useTrackLayout(activeCanvas: CanvasWithPanels | null): { items: TrackLayoutItem[]; totalWidth: number } {
    return useMemo(() => {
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
}

export function useSelectedTrack(activeCanvas: CanvasWithPanels | null, selectedTrackId: string | null) {
    return useMemo(() => {
        if (!activeCanvas || !selectedTrackId) return null;
        for (const panel of activeCanvas.panels) {
            const track = panel.tracks.find((t) => t.trackId === selectedTrackId);
            if (track) return track;
        }
        return null;
    }, [activeCanvas, selectedTrackId]);
}

export function useSelectedTrackContext(activeCanvas: CanvasWithPanels | null, selectedTrackId: string | null) {
    return useMemo(() => {
        if (!activeCanvas || !selectedTrackId) return null;
        for (const panel of activeCanvas.panels) {
            const index = panel.tracks.findIndex((t) => t.trackId === selectedTrackId);
            if (index >= 0) return { panelId: panel.panelId, index, track: panel.tracks[index] };
        }
        return null;
    }, [activeCanvas, selectedTrackId]);
}

export function useSelectedCurveContext(activeCanvas: CanvasWithPanels | null, selectedCurveInstanceId: string | null) {
    return useMemo(() => {
        if (!activeCanvas || !selectedCurveInstanceId) return null;
        for (const panel of activeCanvas.panels) {
            for (const track of panel.tracks) {
                const curve = track.curves.find((c) => c.instanceId === selectedCurveInstanceId);
                if (curve) return { panelId: panel.panelId, track, curve };
            }
        }
        return null;
    }, [activeCanvas, selectedCurveInstanceId]);
}

export function useSelectedCurveContexts(activeCanvas: CanvasWithPanels | null, selectedCurveInstanceIds: string[]) {
    return useMemo(() => {
        if (!activeCanvas || selectedCurveInstanceIds.length === 0) return [] as Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>;
        const contexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> = [];
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (selectedCurveInstanceIds.includes(curve.instanceId)) contexts.push({ panelId: panel.panelId, trackId: track.trackId, curve });
                });
            });
        });
        return contexts;
    }, [activeCanvas, selectedCurveInstanceIds]);
}

export function useSelectedCurvePairForBetween(selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>) {
    return useMemo(() => {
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
}

export function useNextCanvasName(canvases: Array<{ name: string }>): string {
    return useMemo(() => {
        const usedIndexes = canvases.map((c) => {
            const match = c.name.match(/^Well Canvas (\d+)$/);
            return match ? Number.parseInt(match[1], 10) : 0;
        }).filter((i) => i > 0);
        const nextIndex = usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 1;
        return `Well Canvas ${nextIndex}`;
    }, [canvases]);
}

interface CurveDataEntry { depth: number[]; value: (number | null)[]; unit?: string; }

export function useTooltipValues(
    activeCanvas: CanvasWithPanels | null,
    cursorDepth: number | null,
    crosshairEnabled: boolean,
    curveDataMapRef: React.MutableRefObject<Map<string, CurveDataEntry>>,
    curveDataVersion: number,
): Array<{ instanceId: string; curveName: string; value: number | null; unit?: string; color: string }> {
    return useMemo(() => {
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
                    values.push({ instanceId: curve.instanceId, curveName: curve.curveName, value: index >= 0 ? data.value[index] ?? null : null, unit: curve.unit ?? data.unit, color: curve.color });
                });
            });
        });
        return values;
    }, [activeCanvas, cursorDepth, curveDataVersion, crosshairEnabled]);
}

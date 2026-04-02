import { useMemo } from 'react';
import type { CanvasDocument, CurveOnTrack, Track } from '../features/canvas-engine/models';

export interface CurveContext {
    panelId: string;
    track: Track;
    curve: CurveOnTrack;
}

export function useSelectedCurveContext(activeCanvas: CanvasDocument | null, selectedCurveInstanceId: string | null): CurveContext | null {
    return useMemo((): CurveContext | null => {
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

export function useSelectedCurveContexts(
    activeCanvas: CanvasDocument | null,
    selectedCurveInstanceIds: string[],
): Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> {
    return useMemo(() => {
        if (!activeCanvas || selectedCurveInstanceIds.length === 0) return [];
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

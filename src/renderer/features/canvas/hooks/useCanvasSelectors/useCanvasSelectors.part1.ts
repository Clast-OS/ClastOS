import { useMemo } from 'react';
import type { CanvasDocument, Track, CurveOnTrack } from '../../../canvas-engine/models';
import { computeWellTrackLayout } from '../../../canvas-engine/wellTrackLayout';

export interface TrackLayoutItem {
    panelId: string;
    trackId: string;
    wellId: string;
    x: number;
    width: number;
}

export interface TrackLayout {
    items: TrackLayoutItem[];
    totalWidth: number;
}

export interface TrackContext {
    panelId: string;
    index: number;
    track: Track;
}

export interface CurveContext {
    panelId: string;
    track: Track;
    curve: CurveOnTrack;
}

export function useTrackLayout(activeCanvas: CanvasDocument | null): TrackLayout {
    return useMemo(() => {
        if (!activeCanvas) return { items: [], totalWidth: 0 };
        const layout = computeWellTrackLayout(activeCanvas.panels, activeCanvas.wellSeparatorWidth);
        return {
            items: layout.items.map((item) => ({ panelId: item.panelId, trackId: item.trackId, wellId: item.wellId, x: item.x, width: item.width })),
            totalWidth: layout.totalWidth,
        };
    }, [activeCanvas]);
}

export function useSelectedTrack(activeCanvas: CanvasDocument | null, selectedTrackId: string | null): Track | null {
    return useMemo(() => {
        if (!activeCanvas || !selectedTrackId) return null;
        for (const panel of activeCanvas.panels) {
            const track = panel.tracks.find((t) => t.trackId === selectedTrackId);
            if (track) return track;
        }
        return null;
    }, [activeCanvas, selectedTrackId]);
}

export function useSelectedTrackContext(activeCanvas: CanvasDocument | null, selectedTrackId: string | null): TrackContext | null {
    return useMemo((): TrackContext | null => {
        if (!activeCanvas || !selectedTrackId) return null;
        for (const panel of activeCanvas.panels) {
            const index = panel.tracks.findIndex((t) => t.trackId === selectedTrackId);
            if (index >= 0) return { panelId: panel.panelId, index, track: panel.tracks[index] };
        }
        return null;
    }, [activeCanvas, selectedTrackId]);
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

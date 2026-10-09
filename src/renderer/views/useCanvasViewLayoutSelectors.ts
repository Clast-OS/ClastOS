import { useMemo } from 'react';
import type { CurveOnTrack, TrackType } from '../features/canvas-engine/models';
import { computeWellTrackLayout } from '../features/canvas-engine/wellTrackLayout';

export interface TrackLayoutItem { panelId: string; trackId: string; wellId: string; x: number; width: number; }

interface CanvasWithPanels {
    wellSeparatorWidth?: number;
    panels: Array<{
        panelId: string;
        tracks: Array<{ trackId: string; width: number; curves: CurveOnTrack[]; trackType?: TrackType }>;
    }>;
}

export function useTrackLayout(activeCanvas: CanvasWithPanels | null): { items: TrackLayoutItem[]; totalWidth: number } {
    return useMemo(() => {
        if (!activeCanvas) return { items: [], totalWidth: 0 };
        const layout = computeWellTrackLayout(activeCanvas.panels, activeCanvas.wellSeparatorWidth);
        return {
            items: layout.items.map((item) => ({ panelId: item.panelId, trackId: item.trackId, wellId: item.wellId, x: item.x, width: item.width })),
            totalWidth: layout.totalWidth,
        };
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

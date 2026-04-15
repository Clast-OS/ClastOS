import { useMemo } from 'react';
import type { CurveOnTrack, TrackType } from '../features/canvas-engine/models';
import { DEPTH_TRACK_WIDTH } from '../features/canvas-engine/DepthTrack';

export interface TrackLayoutItem { panelId: string; trackId: string; x: number; width: number; }

interface CanvasWithPanels {
    panels: Array<{
        panelId: string;
        tracks: Array<{ trackId: string; width: number; curves: CurveOnTrack[]; trackType?: TrackType }>;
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

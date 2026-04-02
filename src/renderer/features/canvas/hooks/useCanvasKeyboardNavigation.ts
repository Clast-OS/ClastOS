import React from 'react';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { useCanvasStore } from '../../../stores/canvasStore';

interface NavigationDeps {
    activeCanvasId: string | null;
    selectedTrackId: string | null;
    selectedCurveContext: { panelId: string; track: { trackId: string; curves: CurveOnTrack[] }; curve: CurveOnTrack } | null;
    selectTrack: (trackId: string | null) => void;
}

export function handleCanvasNavigation(event: React.KeyboardEvent<HTMLDivElement>, tracks: Array<{ trackId: string }>, deps: NavigationDeps): boolean {
    const { activeCanvasId, selectedTrackId, selectedCurveContext, selectTrack } = deps;

    if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const idx = tracks.findIndex((t) => t.trackId === selectedTrackId);
        selectTrack(tracks[Math.max(0, idx === -1 ? 0 : (idx - 1 + tracks.length) % tracks.length)]?.trackId ?? null);
        return true;
    }

    if (event.key === 'ArrowRight') {
        event.preventDefault();
        const idx = tracks.findIndex((t) => t.trackId === selectedTrackId);
        selectTrack(tracks[(idx === -1 ? 0 : (idx + 1) % tracks.length)]?.trackId ?? null);
        return true;
    }

    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && selectedCurveContext && activeCanvasId) {
        event.preventDefault();
        useCanvasStore.getState().reorderCurveOnTrack(
            activeCanvasId, selectedCurveContext.panelId, selectedCurveContext.track.trackId,
            selectedCurveContext.curve.instanceId, event.key === 'ArrowUp' ? -1 : 1,
        );
        return true;
    }

    return false;
}

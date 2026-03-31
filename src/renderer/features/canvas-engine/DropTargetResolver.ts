import type { CanvasDocument } from './models';
import type { RenderTrack } from './types';

export type CurveDropTarget =
    | { type: 'track'; panelId: string; trackId: string }
    | { type: 'insert'; panelId: string; insertIndex: number };

type FlattenedTrack = RenderTrack & { panelId: string };

export function findTrackAtX(flattenedTracks: FlattenedTrack[], x: number): FlattenedTrack | null {
    return flattenedTracks.find((track) => x >= track.x && x <= track.x + track.width) ?? null;
}

export function resolveDropTarget(
    x: number,
    flattenedTracks: FlattenedTrack[],
    canvasDocument: CanvasDocument | null,
): CurveDropTarget | null {
    if (!canvasDocument || flattenedTracks.length === 0) return null;
    const tracks = flattenedTracks;
    const insideTrack = tracks.find((track) => x >= track.x && x <= track.x + track.width);
    if (insideTrack) {
        const panel = canvasDocument.panels.find((item) => item.panelId === insideTrack.panelId);
        const panelTrackIndex = panel?.tracks.findIndex((item) => item.trackId === insideTrack.trackId) ?? -1;
        const edgeThreshold = Math.max(8, Math.min(24, insideTrack.width * 0.12));
        const localX = x - insideTrack.x;
        if (panel && panelTrackIndex >= 0) {
            if (localX <= edgeThreshold) return { type: 'insert', panelId: insideTrack.panelId, insertIndex: panelTrackIndex };
            if (localX >= insideTrack.width - edgeThreshold) return { type: 'insert', panelId: insideTrack.panelId, insertIndex: panelTrackIndex + 1 };
        }
        return { type: 'track', panelId: insideTrack.panelId, trackId: insideTrack.trackId };
    }
    const firstTrack = tracks[0];
    const lastTrack = tracks[tracks.length - 1];
    if (x < firstTrack.x) return { type: 'insert', panelId: firstTrack.panelId, insertIndex: 0 };
    if (x > lastTrack.x + lastTrack.width) {
        const panel = canvasDocument.panels.find((item) => item.panelId === lastTrack.panelId);
        return { type: 'insert', panelId: lastTrack.panelId, insertIndex: panel?.tracks.length ?? 0 };
    }
    for (let index = 0; index < tracks.length - 1; index += 1) {
        const leftTrack = tracks[index];
        const rightTrack = tracks[index + 1];
        const leftEdge = leftTrack.x + leftTrack.width;
        if (x <= leftEdge || x >= rightTrack.x) continue;
        if (leftTrack.panelId === rightTrack.panelId) {
            const panel = canvasDocument.panels.find((item) => item.panelId === rightTrack.panelId);
            const insertIndex = panel?.tracks.findIndex((item) => item.trackId === rightTrack.trackId) ?? 0;
            return { type: 'insert', panelId: rightTrack.panelId, insertIndex: Math.max(insertIndex, 0) };
        }
        const distanceToLeft = x - leftEdge;
        const distanceToRight = rightTrack.x - x;
        if (distanceToLeft <= distanceToRight) {
            const leftPanel = canvasDocument.panels.find((item) => item.panelId === leftTrack.panelId);
            return { type: 'insert', panelId: leftTrack.panelId, insertIndex: leftPanel?.tracks.length ?? 0 };
        }
        return { type: 'insert', panelId: rightTrack.panelId, insertIndex: 0 };
    }
    const nearestTrack = tracks.reduce((closest, track) => {
        const closestDistance = Math.abs(x - (closest.x + closest.width / 2));
        const nextDistance = Math.abs(x - (track.x + track.width / 2));
        return nextDistance < closestDistance ? track : closest;
    }, tracks[0]);
    return { type: 'track', panelId: nearestTrack.panelId, trackId: nearestTrack.trackId };
}

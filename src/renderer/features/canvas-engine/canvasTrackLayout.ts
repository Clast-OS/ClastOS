import type { CanvasDocument } from './models';
import type { RenderTrack } from './types';
import type { FlattenedTrack } from './canvasEngineTypes';
import type { CurveDropTarget } from './CanvasEngine';
import { DEPTH_TRACK_WIDTH } from './DepthTrack';
import { CurveTrack } from './CurveTrack';
import * as PIXI from 'pixi.js';

export function getTrackAtX(flattenedTracks: FlattenedTrack[], x: number): RenderTrack | null {
    return flattenedTracks.find((track) => x >= track.x && x <= track.x + track.width) ?? null;
}

export function getDropTargetAtX(
    flattenedTracks: FlattenedTrack[],
    canvasDocument: CanvasDocument,
    x: number,
): CurveDropTarget | null {
    if (flattenedTracks.length === 0) return null;

    const tracks = flattenedTracks;
    const insideTrack = tracks.find((t) => x >= t.x && x <= t.x + t.width);

    if (insideTrack) {
        const panel = canvasDocument.panels.find((p) => p.panelId === insideTrack.panelId);
        const panelTrackIndex = panel?.tracks.findIndex((t) => t.trackId === insideTrack.trackId) ?? -1;
        const edgeThreshold = Math.max(8, Math.min(24, insideTrack.width * 0.12));
        const localX = x - insideTrack.x;

        if (panel && panelTrackIndex >= 0) {
            if (localX <= edgeThreshold) {
                return { type: 'insert', panelId: insideTrack.panelId, insertIndex: panelTrackIndex };
            }
            if (localX >= insideTrack.width - edgeThreshold) {
                return { type: 'insert', panelId: insideTrack.panelId, insertIndex: panelTrackIndex + 1 };
            }
        }

        return { type: 'track', panelId: insideTrack.panelId, trackId: insideTrack.trackId };
    }

    const firstTrack = tracks[0];
    const lastTrack = tracks[tracks.length - 1];

    if (x < firstTrack.x) {
        return { type: 'insert', panelId: firstTrack.panelId, insertIndex: 0 };
    }

    if (x > lastTrack.x + lastTrack.width) {
        const panel = canvasDocument.panels.find((p) => p.panelId === lastTrack.panelId);
        return { type: 'insert', panelId: lastTrack.panelId, insertIndex: panel?.tracks.length ?? 0 };
    }

    for (let i = 0; i < tracks.length - 1; i += 1) {
        const left = tracks[i];
        const right = tracks[i + 1];
        const leftEdge = left.x + left.width;
        if (x <= leftEdge || x >= right.x) continue;

        if (left.panelId === right.panelId) {
            const panel = canvasDocument.panels.find((p) => p.panelId === right.panelId);
            const insertIndex = panel?.tracks.findIndex((t) => t.trackId === right.trackId) ?? 0;
            return { type: 'insert', panelId: right.panelId, insertIndex: Math.max(insertIndex, 0) };
        }

        const distToLeft = x - leftEdge;
        const distToRight = right.x - x;
        if (distToLeft <= distToRight) {
            const leftPanel = canvasDocument.panels.find((p) => p.panelId === left.panelId);
            return { type: 'insert', panelId: left.panelId, insertIndex: leftPanel?.tracks.length ?? 0 };
        }
        return { type: 'insert', panelId: right.panelId, insertIndex: 0 };
    }

    const nearest = tracks.reduce((closest, track) => {
        const cd = Math.abs(x - (closest.x + closest.width / 2));
        const nd = Math.abs(x - (track.x + track.width / 2));
        return nd < cd ? track : closest;
    }, tracks[0]);

    return { type: 'track', panelId: nearest.panelId, trackId: nearest.trackId };
}

export function rebuildTracks(
    canvasDocument: CanvasDocument | null,
    curveTracks: Map<string, CurveTrack>,
    stage: PIXI.Container,
): FlattenedTrack[] {
    const usedTrackIds = new Set<string>();
    const flattenedTracks: FlattenedTrack[] = [];

    if (!canvasDocument) return flattenedTracks;

    let currentX = DEPTH_TRACK_WIDTH;
    canvasDocument.panels.forEach((panel) => {
        panel.tracks.forEach((track) => {
            flattenedTracks.push({ ...track, panelId: panel.panelId, x: currentX });
            usedTrackIds.add(track.trackId);
            currentX += track.width;

            if (!curveTracks.has(track.trackId)) {
                const curveTrack = new CurveTrack();
                curveTracks.set(track.trackId, curveTrack);
                stage.addChild(curveTrack.container);
            }
        });
    });

    curveTracks.forEach((track, trackId) => {
        if (!usedTrackIds.has(trackId)) {
            stage.removeChild(track.container);
            curveTracks.delete(trackId);
        }
    });

    return flattenedTracks;
}

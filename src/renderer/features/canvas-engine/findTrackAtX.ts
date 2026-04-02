import type { RenderTrack } from './types';

export type CurveDropTarget =
    | { type: 'track'; panelId: string; trackId: string }
    | { type: 'insert'; panelId: string; insertIndex: number };

type FlattenedTrack = RenderTrack & { panelId: string };

export function findTrackAtX(flattenedTracks: FlattenedTrack[], x: number): FlattenedTrack | null {
    return flattenedTracks.find((track) => x >= track.x && x <= track.x + track.width) ?? null;
}

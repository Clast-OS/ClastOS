import * as PIXI from 'pixi.js';
import type { CanvasDocument } from './models';
import { CurveTrack } from './CurveTrack';
import { DepthTrack } from './DepthTrack';
import type { RenderTrack } from './types';
import { computeWellTrackLayout } from './wellTrackLayout';

export interface WellGroup {
    wellId: string;
    wellName: string;
    depthTrack: DepthTrack;
    depthTrackX: number;
    tracks: Array<RenderTrack & { panelId: string }>;
}

/**
 * Rebuilds the track layout grouped by well. Positioning comes from the
 * shared computeWellTrackLayout so the engine paints exactly what the
 * view-side scroll container measures; this function only manages the Pixi
 * object lifecycle (DepthTrack/CurveTrack reuse and cleanup) around it.
 *
 * Grouping rule (NOT by panel — all panels feed one flat list, and the drop
 * handler always targets the primary panel): tracks group by the wellId of
 * each track's first curve, so curves from Well A and Well B dropped onto the
 * same canvas separate into adjacent well blocks. See computeWellTrackLayout
 * for the full layout contract.
 */
export function rebuildTracks(
    canvasDocument: CanvasDocument | null,
    curveTracks: Map<string, CurveTrack>,
    stage: PIXI.Container,
    depthTrackContainer: PIXI.Container,
    existingWellGroups: WellGroup[],
): WellGroup[] {
    if (!canvasDocument) return [];

    const layout = computeWellTrackLayout(canvasDocument.panels, canvasDocument.wellSeparatorWidth);
    const usedTrackIds = new Set<string>();
    const usedWellIds = new Set<string>(layout.groups.map((group) => group.wellId));

    const newGroups: WellGroup[] = [];
    const existingDTMap = new Map(existingWellGroups.map((g) => [g.wellId, g.depthTrack]));

    for (const group of layout.groups) {
        // Reuse existing DepthTrack or create a new one
        let dt = existingDTMap.get(group.wellId);
        if (!dt) {
            dt = new DepthTrack();
            depthTrackContainer.addChild(dt.container);
        }
        dt.container.x = group.depthTrackX;

        // Add all tracks for this well
        const groupTracks: Array<RenderTrack & { panelId: string }> = [];
        for (const entry of group.entries) {
            const track = canvasDocument.panels[entry.panelIndex].tracks[entry.trackIndex];
            groupTracks.push({ ...track, panelId: entry.panelId, x: entry.x });
            usedTrackIds.add(track.trackId);
            if (!curveTracks.has(track.trackId)) {
                const ct = new CurveTrack();
                curveTracks.set(track.trackId, ct);
                stage.addChild(ct.container);
            }
        }

        newGroups.push({ wellId: group.wellId, wellName: group.wellName, depthTrack: dt, depthTrackX: group.depthTrackX, tracks: groupTracks });
    }

    // --- Cleanup: remove curve tracks and depth track containers no longer in use ---
    curveTracks.forEach((track, id) => {
        if (!usedTrackIds.has(id)) { stage.removeChild(track.container); curveTracks.delete(id); }
    });
    existingWellGroups.forEach((g) => {
        if (!usedWellIds.has(g.wellId)) depthTrackContainer.removeChild(g.depthTrack.container);
    });

    return newGroups;
}

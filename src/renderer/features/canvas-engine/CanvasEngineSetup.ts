import * as PIXI from 'pixi.js';
import type { CanvasDocument } from './models';
import { CurveTrack } from './CurveTrack';
import { DepthTrack, DEPTH_TRACK_WIDTH } from './DepthTrack';
import type { RenderTrack } from './types';

/** Pixel gap inserted between adjacent well groups when not overridden by the document */
const DEFAULT_WELL_SEPARATOR_GAP = 48;

export interface WellGroup {
    wellId: string;
    wellName: string;
    depthTrack: DepthTrack;
    depthTrackX: number;
    tracks: Array<RenderTrack & { panelId: string }>;
}

/**
 * Rebuilds the track layout grouped by well.
 *
 * Groups tracks by the wellId of each track's first curve — NOT by panel.  All
 * panels in the CanvasDocument put their tracks into the same flat list (the
 * drop handler always targets the primary panel), so panel-level grouping would
 * never separate wells.  Track-level grouping correctly handles the common case
 * where a user drops curves from Well A and Well B onto the same canvas.
 *
 * Layout (left → right, one block per distinct wellId in first-appearance order):
 *   [DepthTrack 80px][Track …][Track …]  ←16px gap→  [DepthTrack 80px][Track …]
 *
 * Tracks whose curves carry no wellId (empty or zone tracks) fall back to the
 * wellId of the most-recently-seen real well so they stay visually adjacent to
 * their owning well.  If no real well has been seen yet they collect under a
 * synthetic '__default__' group.
 */
export function rebuildTracks(
    canvasDocument: CanvasDocument | null,
    curveTracks: Map<string, CurveTrack>,
    stage: PIXI.Container,
    depthTrackContainer: PIXI.Container,
    existingWellGroups: WellGroup[],
): WellGroup[] {
    if (!canvasDocument) return [];

    const wellSeparatorGap = canvasDocument.wellSeparatorWidth ?? DEFAULT_WELL_SEPARATOR_GAP;
    const usedTrackIds = new Set<string>();

    // --- Step 1: Flatten all tracks from all panels, resolve per-track wellId ---
    const wellOrder: string[] = [];
    const wellMap = new Map<string, {
        wellId: string;
        wellName: string;
        entries: Array<{ track: CanvasDocument['panels'][number]['tracks'][number]; panelId: string }>;
    }>();

    const addToWell = (wellId: string, wellName: string, track: CanvasDocument['panels'][number]['tracks'][number], panelId: string) => {
        if (!wellMap.has(wellId)) {
            wellMap.set(wellId, { wellId, wellName, entries: [] });
            wellOrder.push(wellId);
        }
        wellMap.get(wellId)!.entries.push({ track, panelId });
    };

    let lastRealWellId = '__default__';
    let lastRealWellName = '';

    for (const panel of canvasDocument.panels) {
        for (const track of panel.tracks) {
            // Resolve wellId from the track's own curves
            const firstCurve = track.curves.find((c) => c.wellId);
            if (firstCurve) {
                lastRealWellId = firstCurve.wellId;
                lastRealWellName = firstCurve.wellName ?? '';
                addToWell(lastRealWellId, lastRealWellName, track, panel.panelId);
            } else {
                // Empty / zone / depth track: attach to the most-recently-seen well
                addToWell(lastRealWellId, lastRealWellName, track, panel.panelId);
            }
        }
    }

    // --- Step 2: Position each well group left-to-right ---
    const newGroups: WellGroup[] = [];
    const existingDTMap = new Map(existingWellGroups.map((g) => [g.wellId, g.depthTrack]));
    const usedWellIds = new Set<string>();
    let cx = 0;

    for (let wi = 0; wi < wellOrder.length; wi++) {
        const wellId = wellOrder[wi];
        const { wellName, entries } = wellMap.get(wellId)!;
        usedWellIds.add(wellId);

        if (entries.length === 0) continue; // guard (shouldn't happen)

        // Reuse existing DepthTrack or create a new one
        let dt = existingDTMap.get(wellId);
        if (!dt) {
            dt = new DepthTrack();
            depthTrackContainer.addChild(dt.container);
        }
        dt.container.x = cx;
        const depthTrackX = cx;
        cx += DEPTH_TRACK_WIDTH;

        // Add all tracks for this well
        const groupTracks: Array<RenderTrack & { panelId: string }> = [];
        for (const { track, panelId } of entries) {
            groupTracks.push({ ...track, panelId, x: cx });
            usedTrackIds.add(track.trackId);
            cx += track.width;
            if (!curveTracks.has(track.trackId)) {
                const ct = new CurveTrack();
                curveTracks.set(track.trackId, ct);
                stage.addChild(ct.container);
            }
        }

        newGroups.push({ wellId, wellName, depthTrack: dt, depthTrackX, tracks: groupTracks });

        // Separator gap between wells (not after the last group)
        if (wi < wellOrder.length - 1) cx += wellSeparatorGap;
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

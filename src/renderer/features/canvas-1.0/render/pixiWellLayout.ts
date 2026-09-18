import {
  DEPTH_TRACK_WIDTH,
  DEFAULT_WELL_SEPARATOR_GAP,
  type PanelLayout,
} from './pixiHostContext';
import type { CanvasDocument, Track } from '../types';

export function layoutPanelWells(doc: CanvasDocument | null, layout: PanelLayout, tracks: Track[]): void {
  const gap = doc?.wellSeparatorWidth ?? DEFAULT_WELL_SEPARATOR_GAP;
  const wellOrder: string[] = [];
  const wellMap = new Map<string, { wellName: string; tracks: Track[] }>();
  let lastWellId = '__default__';
  let lastWellName = '';
  for (const track of tracks) {
    const firstCurve = (track.curves ?? []).find((c) => c.wellId);
    if (firstCurve) {
      lastWellId = firstCurve.wellId;
      lastWellName = firstCurve.wellName ?? '';
    }
    let entry = wellMap.get(lastWellId);
    if (!entry) {
      entry = { wellName: lastWellName, tracks: [] };
      wellMap.set(lastWellId, entry);
      wellOrder.push(lastWellId);
    }
    entry.tracks.push(track);
  }

  let cx = 0;
  for (let wi = 0; wi < wellOrder.length; wi += 1) {
    const wellId = wellOrder[wi] ?? '__default__';
    const group = wellMap.get(wellId);
    if (!group) continue;
    layout.wells.push({ wellId, wellName: group.wellName, depthTrackX: cx });
    layout.tracks.push({
      trackId: `__depth__${wellId}`,
      wellId,
      wellName: group.wellName,
      isDepthTrack: true,
      x: cx,
      width: DEPTH_TRACK_WIDTH,
    });
    cx += DEPTH_TRACK_WIDTH;
    for (const track of group.tracks) {
      const width = Math.max(60, track.width || 180);
      layout.tracks.push({ trackId: track.trackId, wellId, wellName: group.wellName, isDepthTrack: false, x: cx, width });
      cx += width;
    }
    if (wi < wellOrder.length - 1) cx += gap;
  }
}

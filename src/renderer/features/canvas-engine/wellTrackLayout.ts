import { DEPTH_TRACK_WIDTH } from './DepthTrack';

/** Pixel gap inserted between adjacent well groups when the document has no override. */
export const DEFAULT_WELL_SEPARATOR_GAP = 48;

const FALLBACK_WELL_ID = '__default__';

export interface WellTrackLayoutTrack {
  trackId: string;
  width: number;
  curves: Array<{ wellId?: string | null; wellName?: string | null }>;
}

export interface WellTrackLayoutPanel {
  panelId: string;
  tracks: WellTrackLayoutTrack[];
}

export interface WellTrackLayoutItem {
  panelId: string;
  panelIndex: number;
  trackId: string;
  trackIndex: number;
  wellId: string;
  x: number;
  width: number;
}

export interface WellTrackLayoutGroup {
  wellId: string;
  wellName: string;
  depthTrackX: number;
  entries: WellTrackLayoutItem[];
}

export interface WellTrackLayout {
  groups: WellTrackLayoutGroup[];
  items: WellTrackLayoutItem[];
  totalWidth: number;
}

/**
 * Single source of truth for horizontal track layout, shared by the Pixi
 * engine and every view-side consumer (scroll width, resize handles, drop
 * targeting). Previously each side computed its own x positions and the view
 * side ignored per-well depth tracks and separator gaps, so multi-well
 * canvases rendered wider than the scroll container and the overflow was
 * unreachable.
 *
 * Layout (left → right, one block per distinct wellId in first-appearance order):
 *   [DepthTrack 80px][Track …][Track …]  ←gap→  [DepthTrack 80px][Track …]
 *
 * Tracks whose curves carry no wellId (empty, zone, or depth tracks) fall back
 * to the most-recently-seen real well so they stay visually adjacent to their
 * owning well. If no real well has been seen yet they collect under a
 * synthetic '__default__' group.
 */
export function computeWellTrackLayout(
  panels: WellTrackLayoutPanel[],
  wellSeparatorWidth?: number | null,
): WellTrackLayout {
  const separatorGap = wellSeparatorWidth ?? DEFAULT_WELL_SEPARATOR_GAP;
  const groups: WellTrackLayoutGroup[] = [];
  const groupByWellId = new Map<string, WellTrackLayoutGroup>();
  let lastRealWellId = FALLBACK_WELL_ID;
  let lastRealWellName = '';

  panels.forEach((panel, panelIndex) => {
    panel.tracks.forEach((track, trackIndex) => {
      const firstCurve = track.curves.find((curve) => curve.wellId);
      let wellId = lastRealWellId;
      let wellName = lastRealWellName;
      if (firstCurve?.wellId) {
        wellId = firstCurve.wellId;
        wellName = firstCurve.wellName ?? '';
        lastRealWellId = wellId;
        lastRealWellName = wellName;
      }
      let group = groupByWellId.get(wellId);
      if (!group) {
        group = { wellId, wellName, depthTrackX: 0, entries: [] };
        groupByWellId.set(wellId, group);
        groups.push(group);
      }
      group.entries.push({
        panelId: panel.panelId,
        panelIndex,
        trackId: track.trackId,
        trackIndex,
        wellId,
        x: 0,
        width: track.width,
      });
    });
  });

  const items: WellTrackLayoutItem[] = [];
  let cx = 0;
  groups.forEach((group, groupIndex) => {
    group.depthTrackX = cx;
    cx += DEPTH_TRACK_WIDTH;
    group.entries.forEach((entry) => {
      entry.x = cx;
      cx += entry.width;
      items.push(entry);
    });
    if (groupIndex < groups.length - 1) cx += separatorGap;
  });

  return { groups, items, totalWidth: cx };
}

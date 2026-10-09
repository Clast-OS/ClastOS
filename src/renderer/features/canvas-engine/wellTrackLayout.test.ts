import { describe, expect, it } from 'vitest';
import { computeWellTrackLayout, DEFAULT_WELL_SEPARATOR_GAP } from './wellTrackLayout';
import { DEPTH_TRACK_WIDTH } from './DepthTrack';

function curve(wellId: string | null, wellName?: string) {
  return { wellId, wellName: wellName ?? `${wellId}-name` };
}

describe('computeWellTrackLayout', () => {
  it('lays out a single well with one depth track and no gaps', () => {
    const layout = computeWellTrackLayout([{
      panelId: 'panel-1',
      tracks: [
        { trackId: 'track-1', width: 180, curves: [curve('well-1')] },
        { trackId: 'track-2', width: 200, curves: [curve('well-1')] },
      ],
    }]);

    expect(layout.groups).toHaveLength(1);
    expect(layout.groups[0]?.depthTrackX).toBe(0);
    expect(layout.items.map((item) => item.x)).toEqual([DEPTH_TRACK_WIDTH, DEPTH_TRACK_WIDTH + 180]);
    expect(layout.totalWidth).toBe(DEPTH_TRACK_WIDTH + 180 + 200);
  });

  it('gives each well its own depth track plus separator gaps', () => {
    const layout = computeWellTrackLayout([{
      panelId: 'panel-1',
      tracks: [
        { trackId: 'track-a1', width: 180, curves: [curve('well-a')] },
        { trackId: 'track-b1', width: 180, curves: [curve('well-b')] },
        { trackId: 'track-b2', width: 180, curves: [curve('well-b')] },
      ],
    }]);

    expect(layout.groups.map((group) => group.wellId)).toEqual(['well-a', 'well-b']);
    const expectedSecondDepthX = DEPTH_TRACK_WIDTH + 180 + DEFAULT_WELL_SEPARATOR_GAP;
    expect(layout.groups[1]?.depthTrackX).toBe(expectedSecondDepthX);
    expect(layout.items.map((item) => item.trackId)).toEqual(['track-a1', 'track-b1', 'track-b2']);
    expect(layout.items[1]?.x).toBe(expectedSecondDepthX + DEPTH_TRACK_WIDTH);
    expect(layout.totalWidth).toBe(
      DEPTH_TRACK_WIDTH + 180 + DEFAULT_WELL_SEPARATOR_GAP + DEPTH_TRACK_WIDTH + 180 + 180,
    );
  });

  it('honours a document separator-width override', () => {
    const layout = computeWellTrackLayout([{
      panelId: 'panel-1',
      tracks: [
        { trackId: 'track-a1', width: 100, curves: [curve('well-a')] },
        { trackId: 'track-b1', width: 100, curves: [curve('well-b')] },
      ],
    }], 16);

    expect(layout.totalWidth).toBe(DEPTH_TRACK_WIDTH + 100 + 16 + DEPTH_TRACK_WIDTH + 100);
  });

  it('attaches well-less tracks to the most recent well', () => {
    const layout = computeWellTrackLayout([{
      panelId: 'panel-1',
      tracks: [
        { trackId: 'track-a1', width: 180, curves: [curve('well-a')] },
        { trackId: 'zones', width: 120, curves: [] },
        { trackId: 'track-b1', width: 180, curves: [curve('well-b')] },
      ],
    }]);

    expect(layout.items.map((item) => item.wellId)).toEqual(['well-a', 'well-a', 'well-b']);
    expect(layout.groups).toHaveLength(2);
  });

  it('collects leading well-less tracks under a default group', () => {
    const layout = computeWellTrackLayout([{
      panelId: 'panel-1',
      tracks: [
        { trackId: 'zones', width: 120, curves: [] },
        { trackId: 'track-a1', width: 180, curves: [curve('well-a')] },
      ],
    }]);

    expect(layout.groups.map((group) => group.wellId)).toEqual(['__default__', 'well-a']);
    expect(layout.totalWidth).toBe(
      DEPTH_TRACK_WIDTH + 120 + DEFAULT_WELL_SEPARATOR_GAP + DEPTH_TRACK_WIDTH + 180,
    );
  });

  it('returns zero width for an empty canvas', () => {
    expect(computeWellTrackLayout([])).toEqual({ groups: [], items: [], totalWidth: 0 });
  });
});

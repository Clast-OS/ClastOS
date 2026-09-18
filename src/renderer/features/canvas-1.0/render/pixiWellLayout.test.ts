import { describe, expect, it } from 'vitest';

import { layoutPanelWells } from './pixiWellLayout';
import type { PanelLayout } from './pixiHostContext';
import type { CanvasDocument, Track } from '../types';

function makeLayout(panelIndex = 0): PanelLayout {
  return {
    panelIndex,
    top: 0,
    height: 200,
    plotHeight: 92,
    depthFrom: 0,
    depthTo: 100,
    pixelsPerUnit: 0.92,
    tracks: [],
    wells: [],
  };
}

function track(trackId: string, wellId: string | null, width = 120): Track {
  return {
    trackId,
    width,
    curves: wellId
      ? [{ instanceId: `${trackId}-c`, curveId: `${trackId}-c`, curveName: 'GR', wellId, wellName: `Well ${wellId}`, color: '#10B981', lineWidth: 1, opacity: 1, scaleMin: 0, scaleMax: 150, scaleType: 'linear', scaleReversed: false, visible: true }]
      : [],
  };
}

describe('layoutPanelWells', () => {
  it('groups tracks by first-appearance wellId and prepends a depth track per well', () => {
    const layout = makeLayout();
    const tracks = [
      track('t1', 'w1'),
      track('t2', 'w1'),
      track('t3', 'w2'),
      track('t4', null),
    ];
    layoutPanelWells(null, layout, tracks);

    expect(layout.wells).toEqual([
      { wellId: 'w1', wellName: 'Well w1', depthTrackX: 0 },
      { wellId: 'w2', wellName: 'Well w2', depthTrackX: 80 + 120 + 120 + 48 },
    ]);
    expect(layout.tracks.map((t) => t.trackId)).toEqual(['__depth__w1', 't1', 't2', '__depth__w2', 't3', 't4']);
    expect(layout.tracks.filter((t) => t.isDepthTrack).every((t) => t.width === 80)).toBe(true);
    expect(layout.tracks[4]?.x).toBe(80 + 120 + 120 + 48 + 80);
  });

  it('uses doc.wellSeparatorWidth for inter-well gaps', () => {
    const doc = { wellSeparatorWidth: 16 } as CanvasDocument;
    const layout = makeLayout();
    layoutPanelWells(doc, layout, [track('t1', 'w1'), track('t2', 'w2')]);

    expect(layout.wells[1]?.depthTrackX).toBe(80 + 120 + 16);
  });

  it('carries a headerless track into the last seen well (classic quirk) and clamps width to 60', () => {
    const layout = makeLayout();
    const tracks = [track('t1', 'w1'), { trackId: 't2', width: 10, curves: [] }];
    layoutPanelWells(null, layout, tracks);

    expect(layout.wells).toHaveLength(1);
    expect(layout.wells[0]?.wellId).toBe('w1');
    expect(layout.tracks.map((t) => t.trackId)).toEqual(['__depth__w1', 't1', 't2']);
    expect(layout.tracks[2]?.width).toBe(60);
  });
});

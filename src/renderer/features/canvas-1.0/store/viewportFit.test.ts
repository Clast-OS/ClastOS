import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBackendJson } from '../../../lib/backendClient';
import { mergeViewportRanges, rangeFromCurveData, resolveFitViewport, viewportCovers } from './viewportFit';
import { useCanvas1Store } from './canvas1Store';
import type { CanvasDocument, CurveData, CurveOnTrack, Panel, Track } from '../types';

vi.mock('../../../lib/backendClient', () => ({ fetchBackendJson: vi.fn() }));

const mockedFetch = fetchBackendJson as unknown as ReturnType<typeof vi.fn>;

function curveOnTrack(curveId: string, wellId: string): CurveOnTrack {
  return {
    instanceId: `i-${curveId}`,
    curveId,
    curveName: curveId,
    wellId,
    wellName: `Well ${wellId}`,
    color: '#10B981',
    lineWidth: 1,
    opacity: 1,
    scaleMin: 0,
    scaleMax: 1,
    scaleType: 'linear',
    scaleReversed: false,
    visible: true,
  };
}

function docWithCurves(curves: Array<{ curveId: string; wellId: string }>, depthFrom = 0, depthTo = 100): CanvasDocument {
  const tracks: Track[] = curves.map((c) => ({
    trackId: `t-${c.curveId}`,
    width: 180,
    curves: [curveOnTrack(c.curveId, c.wellId)],
  }));
  const panel: Panel = {
    panelId: 'p1',
    name: 'Panel 1',
    depthTrack: { width: 80 },
    tracks,
    viewport: { depthFrom, depthTo },
    linkedToMaster: true,
  };
  return {
    canvasId: 'doc',
    name: 'Doc',
    masterViewport: { depthFrom, depthTo },
    panels: [panel],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function makeCurveData(curveId: string, depthFrom: number, depthTo: number, depth: number[] = [depthFrom, depthTo]): CurveData {
  return {
    curveId,
    curveName: curveId,
    unit: 'gAPI',
    depthFrom,
    depthTo,
    depth,
    value: [1, 2],
    qualityFlags: [0, 0],
    minValue: 1,
    maxValue: 2,
    nullCount: 0,
    pointCount: 2,
  } as unknown as CurveData;
}

function curveResponse(id: string, depthFrom: number, depthTo: number) {
  return {
    curve_id: id,
    curve_name: id,
    unit: 'gAPI',
    depth_from: depthFrom,
    depth_to: depthTo,
    depth: [depthFrom, depthTo],
    value: [1, 2],
    quality_flags: [0, 0],
    min_value: 1,
    max_value: 2,
    null_count: 0,
    point_count: 2,
  };
}

function depthRangeResponse(wellId: string, depthFrom: number, depthTo: number) {
  return { well_id: wellId, well_name: `Well ${wellId}`, depth_from: depthFrom, depth_to: depthTo };
}

describe('viewportFit helpers', () => {
  it('unions curve data ranges and falls back to depth arrays', () => {
    const range = rangeFromCurveData([
      makeCurveData('a', 4500, 4750),
      { ...makeCurveData('b', Number.NaN, Number.NaN), depthFrom: Number.NaN, depthTo: Number.NaN, depth: [4600, 4778.29] } as unknown as CurveData,
    ]);
    expect(range).toEqual({ depthFrom: 4500, depthTo: 4778.29 });
  });

  it('pads a single-point depth range and merges ranges', () => {
    expect(rangeFromCurveData([makeCurveData('a', 100, 100)])).toEqual({ depthFrom: 99, depthTo: 101 });
    expect(mergeViewportRanges({ depthFrom: 4500, depthTo: 4750 }, { depthFrom: 4400, depthTo: 4778.29 }))
      .toEqual({ depthFrom: 4400, depthTo: 4778.29 });
    expect(mergeViewportRanges(null, { depthFrom: 0, depthTo: 10 })).toEqual({ depthFrom: 0, depthTo: 10 });
  });

  it('reports coverage only when the viewport contains the full range', () => {
    expect(viewportCovers({ depthFrom: 4500, depthTo: 4778.29 }, { depthFrom: 4500, depthTo: 4778.29 })).toBe(true);
    expect(viewportCovers({ depthFrom: 4500, depthTo: 4778 }, { depthFrom: 4500, depthTo: 4778.29 })).toBe(false);
    expect(viewportCovers(null, { depthFrom: 0, depthTo: 1 })).toBe(false);
  });

  it('resolves a fitted viewport from well dataset ranges when the saved viewport is stale', async () => {
    const doc = docWithCurves([{ curveId: 'gr', wellId: 'w1' }]);
    mockedFetch.mockImplementation((url: string) => {
      if (url === '/wells/w1/depth-range') return Promise.resolve(depthRangeResponse('w1', 4500, 4778.29));
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    const fitted = await resolveFitViewport(doc, [makeCurveData('gr', 4500, 4750)], { depthFrom: 4500, depthTo: 4750 });
    expect(fitted).toEqual({ depthFrom: 4500, depthTo: 4778.29 });

    const covered = await resolveFitViewport(doc, [makeCurveData('gr', 4500, 4750)], { depthFrom: 4500, depthTo: 4778.29 });
    expect(covered).toBeNull();
  });
});

describe('canvas1Store viewport auto-fit', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    useCanvas1Store.getState().reset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('openCanvas renders the full range of the shallowest-to-deepest dataset under the well', async () => {
    const doc = docWithCurves([{ curveId: 'gr', wellId: 'w1' }]);
    useCanvas1Store.setState({ documents: [doc], activeCanvasId: doc.canvasId, status: 'idle' });
    mockedFetch.mockImplementation((url: string) => {
      if (url === '/curves?well_id=w1') return Promise.resolve([{ curve_id: 'gr' }]);
      if (url.startsWith('/curve-data/gr')) return Promise.resolve(curveResponse('gr', 4500, 4750));
      if (url === '/wells/w1/depth-range') return Promise.resolve(depthRangeResponse('w1', 4500, 4778.29));
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    await useCanvas1Store.getState().openCanvas(doc.canvasId);

    expect(useCanvas1Store.getState().viewport).toEqual({ depthFrom: 4500, depthTo: 4778.29 });
  });

  it('reloadCurveData expands the viewport when a shifted curve reaches deeper', async () => {
    const doc = docWithCurves([{ curveId: 'gr', wellId: 'w1' }], 4500, 4750);
    useCanvas1Store.setState({
      documents: [doc],
      activeCanvasId: doc.canvasId,
      curveData: new Map([['gr', makeCurveData('gr', 4500, 4750)]]),
      viewport: { depthFrom: 4500, depthTo: 4750 },
      status: 'idle',
    });
    mockedFetch.mockImplementation((url: string) => {
      if (url === '/curves?well_id=w1') return Promise.resolve([{ curve_id: 'gr' }]);
      if (url.startsWith('/curve-data/gr')) return Promise.resolve(curveResponse('gr', 4502.5, 4752.5));
      if (url === '/wells/w1/depth-range') return Promise.resolve(depthRangeResponse('w1', 4500, 4778.29));
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    await useCanvas1Store.getState().reloadCurveData();

    expect(useCanvas1Store.getState().viewport).toEqual({ depthFrom: 4500, depthTo: 4778.29 });
  });
});

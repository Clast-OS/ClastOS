import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBackendJson } from '../../../lib/backendClient';
import { loadDocumentCurveData } from './loadDocumentCurveData';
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

function docWithCurves(curves: Array<{ curveId: string; wellId: string }>): CanvasDocument {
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
    viewport: { depthFrom: 0, depthTo: 100 },
    linkedToMaster: true,
  };
  return {
    canvasId: 'doc',
    name: 'Doc',
    masterViewport: { depthFrom: 0, depthTo: 100 },
    panels: [panel],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function curveResponse(id: string) {
  return {
    curve_id: id,
    curve_name: id,
    unit: 'gAPI',
    depth_from: 0,
    depth_to: 10,
    depth: [0, 1],
    value: [1, null],
    quality_flags: [0, 1],
    min_value: 1,
    max_value: 1,
    null_count: 1,
    point_count: 2,
  };
}

describe('loadDocumentCurveData', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it('fetches catalog-known curves and reports catalog-missing ones without fetching them', async () => {
    const doc = docWithCurves([
      { curveId: 'known', wellId: 'w1' },
      { curveId: 'deleted', wellId: 'w1' },
    ]);
    mockedFetch.mockImplementation((url: string) => {
      if (url === '/curves?well_id=w1') return Promise.resolve([{ curve_id: 'known' }]);
      if (url.startsWith('/curve-data/known')) return Promise.resolve(curveResponse('known'));
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    const { curveData, missingCurveIds } = await loadDocumentCurveData(doc);
    expect([...curveData.keys()]).toEqual(['known']);
    expect(missingCurveIds).toEqual(['deleted']);
    expect(mockedFetch.mock.calls.map(([url]) => url)).toEqual([
      '/curves?well_id=w1',
      '/curve-data/known?max_points=20000',
    ]);
    expect(curveData.get('known')).toEqual({
      curveId: 'known', curveName: 'known', unit: 'gAPI',
      depthFrom: 0, depthTo: 10, depth: [0, 1], value: [1, null],
      qualityFlags: [0, 1], minValue: 1, maxValue: 1, nullCount: 1, pointCount: 2,
    });
  });

  it('reports curves that fail to fetch as missing', async () => {
    const doc = docWithCurves([{ curveId: 'boom', wellId: 'w1' }]);
    mockedFetch.mockImplementation((url: string) => {
      if (url === '/curves?well_id=w1') return Promise.resolve([{ curve_id: 'boom' }]);
      return Promise.reject(new Error('500'));
    });

    const { curveData, missingCurveIds } = await loadDocumentCurveData(doc);
    expect(curveData.size).toBe(0);
    expect(missingCurveIds).toEqual(['boom']);
  });

  it('returns empty results for documents without curves', async () => {
    const { curveData, missingCurveIds } = await loadDocumentCurveData({
      canvasId: 'd',
      name: 'd',
      panels: [],
      masterViewport: { depthFrom: 0, depthTo: 100 },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });
    expect(curveData.size).toBe(0);
    expect(missingCurveIds).toEqual([]);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});

describe('openCanvas vs reloadCurveData cache semantics', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    useCanvas1Store.getState().reset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function seedStore(doc: CanvasDocument, extraCurveId: string): void {
    const cached: CurveData = {
      curveId: extraCurveId,
      curveName: extraCurveId,
      unit: 'gAPI',
      depthFrom: 0,
      depthTo: 10,
      depth: [0],
      value: [7],
      qualityFlags: [0],
      minValue: 7,
      maxValue: 7,
      nullCount: 0,
      pointCount: 1,
    };
    useCanvas1Store.setState({
      documents: [doc],
      activeCanvasId: doc.canvasId,
      curveData: new Map([[extraCurveId, cached]]),
      status: 'idle',
    });
  }

  it('openCanvas replaces the cache with fresh catalog results', async () => {
    const doc = docWithCurves([{ curveId: 'fresh', wellId: 'w1' }]);
    seedStore(doc, 'stale');
    mockedFetch.mockImplementation((url: string) => {
      if (url === '/curves?well_id=w1') return Promise.resolve([{ curve_id: 'fresh' }]);
      if (url.startsWith('/curve-data/fresh')) return Promise.resolve(curveResponse('fresh'));
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    await useCanvas1Store.getState().openCanvas(doc.canvasId);

    const state = useCanvas1Store.getState();
    expect([...state.curveData.keys()]).toEqual(['fresh']);
    expect(state.missingCurveIds).toEqual([]);
    expect(state.status).toBe('idle');
  });

  it('reloadCurveData merges fresh results over cached entries', async () => {
    const doc = docWithCurves([{ curveId: 'fresh', wellId: 'w1' }]);
    seedStore(doc, 'stale');
    mockedFetch.mockImplementation((url: string) => {
      if (url === '/curves?well_id=w1') return Promise.resolve([{ curve_id: 'fresh' }]);
      if (url.startsWith('/curve-data/fresh')) {
        return Promise.resolve({ ...curveResponse('fresh'), value: [9, null] });
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });

    await useCanvas1Store.getState().reloadCurveData();

    const state = useCanvas1Store.getState();
    expect([...state.curveData.keys()].sort()).toEqual(['fresh', 'stale']);
    expect(state.curveData.get('fresh')?.value).toEqual([9, null]);
    expect(state.status).toBe('idle');
  });
});

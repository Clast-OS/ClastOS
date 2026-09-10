import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAppStore } from '../../shared/stores/appStore';
import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults';
import { useCrossplotStore } from './crossplotStore';
import type { CrossplotConfig, CrossplotData } from './types';

describe('crossplot fetchData', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    useAppStore.setState({ backendPort: null });
  });

  it('commits point data without fetching mineral lines when overlays are off', async () => {
    const chart = chartConfig({ showMineralLines: false });
    const fetchMock = vi.fn(async () => response(dataFixture(42)));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    useAppStore.setState({ backendPort: 8000 });
    useCrossplotStore.setState({
      charts: [chart],
      activeChartId: chart.chartId,
      crossplotData: new Map(),
      crossplotLoading: {},
      crossplotError: {},
      distributionStats: new Map(),
    });

    await useCrossplotStore.getState().fetchData(chart.chartId);

    expect(fetchMock.mock.calls.length).toBe(1);
    expect(useCrossplotStore.getState().crossplotData.get(chart.chartId)?.total_points).toBe(42);
    expect(useCrossplotStore.getState().crossplotLoading[chart.chartId]).toBe(false);
  });

  it('loads mineral lines after committing point data when overlays are enabled', async () => {
    const chart = chartConfig({ showMineralLines: true });
    const mineral = deferredResponse({ lines: [{ name: 'Calcite', color: '#fff', points: [] }] });
    let requestCount = 0;
    const fetchMock = vi.fn(() => {
      requestCount += 1;
      return requestCount === 1 ? Promise.resolve(response(dataFixture(7))) : mineral.promise;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    useAppStore.setState({ backendPort: 8000 });
    useCrossplotStore.setState({
      charts: [chart],
      activeChartId: chart.chartId,
      crossplotData: new Map(),
      crossplotLoading: {},
      crossplotError: {},
      distributionStats: new Map(),
    });

    await useCrossplotStore.getState().fetchData(chart.chartId);

    expect(useCrossplotStore.getState().crossplotData.get(chart.chartId)?.total_points).toBe(7);
    expect(useCrossplotStore.getState().crossplotData.get(chart.chartId)?.mineral_lines).toBe(undefined);

    mineral.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(useCrossplotStore.getState().crossplotData.get(chart.chartId)?.mineral_lines?.[0]?.name).toBe('Calcite');
  });
});

function chartConfig(overrides: Partial<CrossplotConfig>): CrossplotConfig {
  return {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot'),
    chartId: 'chart-1',
    datasets: [{ selectionId: 's1', wellId: 'w1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#10B981', visible: true }],
    xCurve: { curveId: 'x1', curveName: 'NPHI' },
    yCurve: { curveId: 'y1', curveName: 'RHOB' },
    ...overrides,
  };
}

function dataFixture(totalPoints: number): CrossplotData {
  return {
    wells: [],
    points: [],
    total_points: totalPoints,
    x_range: { min: 0, max: 1 },
    y_range: { min: 0, max: 1 },
    c_range: { min: null, max: null },
    ambiguous_matches: [],
  };
}

function response(body: unknown) {
  return {
    ok: true,
    json: async () => body,
  };
}

function deferredResponse(body: unknown) {
  let resolve!: () => void;
  const promise = new Promise((done) => {
    resolve = () => done(response(body));
  });
  return { promise, resolve };
}

import { describe, expect, it } from 'vitest';

import type { CrossplotConfig, CrossplotFilter, CrossplotFilterStatus, CrossplotPoint } from '../crossplot/types';
import { evaluateLocalFilters } from './crossplotFilterUtils';

function chart(overrides: Partial<CrossplotConfig> = {}): CrossplotConfig {
  return {
    chartId: 'chart-1', name: 'Crossplot',
    datasets: [
      { selectionId: 's1', wellId: 'w1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#10B981', visible: true },
      { selectionId: 's2', wellId: 'w2', wellName: 'Well 2', datasetId: null, datasetName: 'All datasets', color: '#3B82F6', visible: true },
    ],
    xCurve: { curveId: 'x', curveName: 'RT' }, yCurve: { curveId: 'y', curveName: 'PHIE' },
    colorCurve: null, xLog: false, yLog: false, xReversed: false, yReversed: false,
    xMin: null, xMax: null, yMin: null, yMax: null, colorBy: 'well', colorRamp: 'blue_red',
    colorMin: null, colorMax: null, intervalMode: 'full', zoneDatasetName: null, zoneNames: [],
    filters: [], groups: [], trendlines: [], pointSize: 3, showXHist: true, showYHist: true,
    showMineralLines: false, hasY2: false, showCoreData: false, pointShape: 'Circle',
    filteredOpacity: 15, pointBorderWidth: 0, pointBorderColor: '#000000',
    gridColor: '#111', gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false,
    ...overrides,
  };
}

function point(overrides: Partial<CrossplotPoint> = {}): CrossplotPoint {
  return {
    well_id: 'w1', dataset_id: null, depth: 1000, x: 10, y: 0.2, c: null,
    passes_filters: true, matched_filters: [], ...overrides,
  };
}

function filter(overrides: Partial<CrossplotFilter> = {}): CrossplotFilter {
  return {
    filterId: 'f1', type: 'curve_expression', label: 'Filter', enabled: true,
    logic: 'AND', inverted: false, color: null, ...overrides,
  };
}

describe('evaluateLocalFilters', () => {
  it('passes everything when no filters are enabled', () => {
    const points = [point({ passes_filters: false })];
    evaluateLocalFilters(points, chart());
    expect(points[0]!.passes_filters).toBe(true);
  });

  it('ignores a fresh curve-expression filter with no curve picked', () => {
    // createFilter seeds expressionCurveName='Select curve...' with default
    // conditions; the backend deactivates it, so points must keep passing.
    const points = [point({ passes_filters: true, matched_filters: [] })];
    evaluateLocalFilters(points, chart({
      filters: [filter({ expressionCurveId: undefined, expressionCurveName: 'Select curve...', conditions: [{ operator: '<', value: 50, logic: 'AND' }] })],
    }));
    expect(points[0]!.passes_filters).toBe(true);
  });

  it('ignores a formation filter with no formations', () => {
    const points = [point({ matched_filters: [] })];
    evaluateLocalFilters(points, chart({ filters: [filter({ type: 'formation', formationNames: [] })] }));
    expect(points[0]!.passes_filters).toBe(true);
  });

  it('ignores a cluster filter with no curve or ids', () => {
    const points = [point({ matched_filters: [] })];
    evaluateLocalFilters(points, chart({ filters: [filter({ type: 'cluster', clusterCurveId: undefined, clusterIds: [] })] }));
    expect(points[0]!.passes_filters).toBe(true);
  });

  it('ignores a depth-range filter with no bounds', () => {
    const points = [point({ matched_filters: [] })];
    evaluateLocalFilters(points, chart({ filters: [filter({ type: 'depth_range', depthFrom: undefined, depthTo: undefined })] }));
    expect(points[0]!.passes_filters).toBe(true);
  });

  it('passes points for server-deactivated filters even when structurally complete', () => {
    // A formation filter with names but no resolvable tops is deactivated by
    // the backend (passes_filters=true, matched empty server-side).
    const status: CrossplotFilterStatus[] = [{ well_id: 'w1', filter_id: 'f1', active: false }];
    const points = [point({ matched_filters: [] })];
    evaluateLocalFilters(
      points,
      chart({ filters: [filter({ type: 'formation', formationNames: ['Brent'] })] }),
      status,
    );
    expect(points[0]!.passes_filters).toBe(true);
  });

  it('scopes server deactivation per well', () => {
    const status: CrossplotFilterStatus[] = [
      { well_id: 'w1', filter_id: 'f1', active: true },
      { well_id: 'w2', filter_id: 'f1', active: false },
    ];
    const points = [point({ well_id: 'w1', matched_filters: [] }), point({ well_id: 'w2', matched_filters: [] })];
    evaluateLocalFilters(
      points,
      chart({ filters: [filter({ type: 'formation', formationNames: ['Brent'] })] }),
      status,
    );
    expect(points[0]!.passes_filters).toBe(false);
    expect(points[1]!.passes_filters).toBe(true);
  });

  it('still applies active depth-range filters', () => {
    const status: CrossplotFilterStatus[] = [{ well_id: 'w1', filter_id: 'f1', active: true }];
    const points = [
      point({ depth: 1000, matched_filters: ['f1'] }),
      point({ depth: 5000, matched_filters: [] }),
    ];
    evaluateLocalFilters(
      points,
      chart({ filters: [filter({ type: 'depth_range', depthFrom: 900, depthTo: 1100 })] }),
      status,
    );
    expect(points[0]!.passes_filters).toBe(true);
    expect(points[1]!.passes_filters).toBe(false);
  });

  it('still evaluates curve expressions over plotted axes locally', () => {
    const points = [point({ x: 10 }), point({ x: 100 })];
    evaluateLocalFilters(points, chart({
      filters: [filter({ expressionCurveId: 'x', expressionCurveName: 'RT', conditions: [{ operator: '<', value: 50, logic: 'AND' }] })],
    }));
    expect(points[0]!.passes_filters).toBe(true);
    expect(points[1]!.passes_filters).toBe(false);
  });

  it('supports the != operator like the backend', () => {
    const points = [point({ x: 10 }), point({ x: 50 })];
    evaluateLocalFilters(points, chart({
      filters: [filter({ expressionCurveId: 'x', expressionCurveName: 'RT', conditions: [{ operator: '!=', value: 50, logic: 'AND' }] })],
    }));
    expect(points[0]!.passes_filters).toBe(true);
    expect(points[1]!.passes_filters).toBe(false);
  });
});

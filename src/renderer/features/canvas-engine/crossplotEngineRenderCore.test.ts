import { describe, expect, it } from 'vitest';

import type { CrossplotConfig, CrossplotData } from '../crossplot/types';
import { resolveReferenceLines } from './crossplotEngineRenderCore';

const PICKETT_OVERLAY = {
  enabled: true, rw: 0.1, a: 1, m: 2, n: 2,
  saturationLines: [1, 0.8, 0.6, 0.4, 0.2, 0.01],
};

function config(overrides: Partial<CrossplotConfig> = {}): CrossplotConfig {
  return {
    chartId: 'chart-1', name: 'Crossplot',
    datasets: [], xCurve: null, yCurve: null, colorCurve: null,
    xLog: false, yLog: false, xReversed: false, yReversed: false,
    xMin: null, xMax: null, yMin: null, yMax: null,
    colorBy: 'well', colorRamp: 'blue_red', colorMin: null, colorMax: null,
    filters: [], groups: [], trendlines: [], pointSize: 3,
    showXHist: true, showYHist: true, showMineralLines: false,
    hasY2: false, showCoreData: false, pointShape: 'Circle', filteredOpacity: 15,
    pointBorderWidth: 0, pointBorderColor: '#000000', gridColor: '#111',
    gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false,
    ...overrides,
  };
}

function data(overrides: Partial<CrossplotData> = {}): CrossplotData {
  return {
    wells: [{
      well_id: 'w1', well_name: 'Well 1', color_assigned: '#10B981',
      x_curve: { curve_id: 'x', curve_name: 'RT', unit: 'ohmm', resolved_via: 'direct' },
      y_curve: { curve_id: 'y', curve_name: 'PHIE', unit: 'v/v', resolved_via: 'direct' },
      color_curve: null, point_count: 0,
    }],
    points: [], total_points: 0,
    x_range: { min: 0.2, max: 2000 }, y_range: { min: 0.01, max: 1 },
    c_range: { min: null, max: null }, ambiguous_matches: [],
    ...overrides,
  };
}

const viewport = { xMin: 0.2, xMax: 2000, yMin: 0.01, yMax: 1 };

const BACKEND_LINES = [{ name: 'Limestone', color: '#94A3B8', label: 'Limestone', points: [{ x: 1, y: 0.5 }, { x: 2, y: 0.4 }] }];

describe('resolveReferenceLines', () => {
  it('resolves nothing for a plain crossplot without mineral lines toggled', () => {
    expect(resolveReferenceLines(config(), data(), viewport)).toEqual([]);
  });

  it('resolves only backend mineral lines for a plain crossplot', () => {
    const lines = resolveReferenceLines(
      config({ showMineralLines: true }),
      data({ mineral_lines: BACKEND_LINES }),
      viewport,
    );
    expect(lines).toEqual(BACKEND_LINES);
    expect(lines.some((line) => (line.label ?? '').startsWith('Sw '))).toBe(false);
  });

  it('resolves labeled Sw saturation lines for an enabled Pickett overlay', () => {
    const lines = resolveReferenceLines(
      config({ pickettOverlay: { ...PICKETT_OVERLAY } }),
      data(),
      viewport,
    );
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.map((line) => line.label)).toContain('Sw 100%');
    expect(lines.every((line) => (line.label ?? '').startsWith('Sw '))).toBe(true);
  });

  it('resolves nothing for a disabled Pickett overlay', () => {
    const lines = resolveReferenceLines(
      config({ pickettOverlay: { ...PICKETT_OVERLAY, enabled: false } }),
      data(),
      viewport,
    );
    expect(lines).toEqual([]);
  });
});

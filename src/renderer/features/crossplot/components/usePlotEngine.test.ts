import { expect, it } from 'vitest';

import { CROSSPLOT_STORE_DEFAULTS } from '../crossplotStore.defaults';
import { shouldPreserveViewportForChartUpdate } from './usePlotEngine';

it('preserves viewport for Pickett overlay-only changes', () => {
  const previous = {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Pickett Plot'),
    chartId: 'chart-1',
    xCurve: { curveId: 'rt-1', curveName: 'RT' },
    yCurve: { curveId: 'phi-1', curveName: 'PHIE' },
    datasets: [{ selectionId: 'dataset:d1', wellId: 'w1', wellName: 'Well 1', datasetId: 'd1', datasetName: 'Main', color: '#60A5FA', visible: true }],
    pickettOverlay: { enabled: true, rw: 0.1, a: 1, m: 2, n: 2, saturationLines: [1, 0.8, 0.6, 0.4, 0.2, 0.01] },
  };
  const current = {
    ...previous,
    pickettOverlay: { ...previous.pickettOverlay, m: 2.4 },
  };

  expect(shouldPreserveViewportForChartUpdate(previous, current, false)).toBe(true);
  expect(shouldPreserveViewportForChartUpdate(previous, current, true)).toBe(false);
  expect(shouldPreserveViewportForChartUpdate(previous, { ...current, xMin: 0.2 }, false)).toBe(false);
});

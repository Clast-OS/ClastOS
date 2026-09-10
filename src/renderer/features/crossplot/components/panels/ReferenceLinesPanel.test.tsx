// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';

import { cleanup, render } from '../../../../test-utils';
import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplotStore.defaults';
import { useCrossplotStore } from '../../crossplotStore';
import { ReferenceLinesPanel } from './ReferenceLinesPanel';

afterEach(() => {
  cleanup();
  const chart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1');
  useCrossplotStore.setState({ charts: [chart], activeChartId: chart.chartId, crossplotData: new Map(), crossplotLoading: {}, crossplotError: {}, distributionStats: new Map() });
});

it('does not show generic reference lines for Pickett plots', () => {
  const chart = {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Pickett Plot'),
    chartId: 'chart-1',
    pickettOverlay: { enabled: true, rw: 0.1, a: 1, m: 2, n: 2, saturationLines: [1, 0.8, 0.6, 0.4, 0.2, 0.01] },
  };
  useCrossplotStore.setState({ charts: [chart], activeChartId: 'chart-1', crossplotData: new Map(), crossplotLoading: {}, crossplotError: {}, distributionStats: new Map() });

  const view = render(<ReferenceLinesPanel />);

  expect(view.queryByText('Reference Lines')).toBe(null);
});

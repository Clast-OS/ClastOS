// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useProjectStore } from '../../../../shared/stores/projectStore';
import { CROSSPLOT_STORE_DEFAULTS } from '../../crossplotStore.defaults';
import { useCrossplotStore } from '../../crossplotStore';
import type { CrossplotConfig } from '../../types';

import { DatasetPanel } from './DatasetPanel';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const makeChart = (): CrossplotConfig => ({
  ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1'),
  chartId: 'chart-1',
  xCurve: { curveId: 'x', curveName: 'GR' },
  yCurve: { curveId: 'y', curveName: 'RHOB' },
});

afterEach(() => {
  document.body.innerHTML = '';
  useProjectStore.setState({ wells: [] });
  const chart = makeChart();
  useCrossplotStore.setState({ charts: [chart], activeChartId: chart.chartId });
});

it('keeps hook order stable when the active chart is cleared after rendering', async () => {
  useProjectStore.setState({
    wells: [{
      well_id: 'well-1',
      well_name: 'Well 1',
      datasets: [{
        id: 'dataset-1',
        name: 'Raw LAS',
        dataset_type: 'raw',
        curves: [
          { curve_id: 'curve-1', name: 'GR', curve_type: 'raw', point_count: 0 },
          { curve_id: 'curve-2', name: 'RHOB', curve_type: 'raw', point_count: 0 },
        ],
      }],
    }],
  });
  useCrossplotStore.setState({ charts: [makeChart()], activeChartId: 'chart-1' });
  const host = document.createElement('div');
  const root = createRoot(host);

  await act(async () => {
    root.render(<DatasetPanel />);
  });
  expect(host.textContent).toContain('Datasets');

  await act(async () => {
    useCrossplotStore.setState({ charts: [], activeChartId: null });
  });
  expect(host.textContent).toBe('');

  await act(async () => {
    root.unmount();
  });
});

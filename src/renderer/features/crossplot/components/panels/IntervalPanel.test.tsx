// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useProjectStore } from '../../../../shared/stores/projectStore';
import type { CrossplotConfig } from '../../types';

import { IntervalPanel } from './IntervalPanel';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = '';
  useProjectStore.setState({ wells: [] });
});

it('renders zonation controls when zone datasets are available', async () => {
  useProjectStore.setState({ wells: [{ well_id: 'w1', well_name: 'Well 1', datasets: [{ id: 'z1', name: 'Zonation', dataset_type: 'zonation', curves: [], zones: [{ id: 'zone-1', name: 'A', top_md: 1000, base_md: 1010 }] }] }] });
  const host = document.createElement('div');
  const root = createRoot(host);
  const chart: CrossplotConfig = { chartId: 'chart-1', name: 'Crossplot', datasets: [{ selectionId: 's1', wellId: 'w1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#fff', visible: true }], xCurve: null, yCurve: null, colorCurve: null, xLog: false, yLog: false, xReversed: false, yReversed: false, xMin: null, xMax: null, yMin: null, yMax: null, colorBy: 'well', colorRamp: 'blue_red', colorMin: null, colorMax: null, intervalMode: 'zones', zoneDatasetName: 'Zonation', zoneNames: [], filters: [], groups: [], trendlines: [], pointSize: 3, showXHist: true, showYHist: true, showMineralLines: false, hasY2: false, showCoreData: false, pointShape: 'Circle', filteredOpacity: 15, pointBorderWidth: 0, pointBorderColor: '#000', gridColor: '#111', gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false };

  await act(async () => root.render(<IntervalPanel activeChartId="chart-1" chart={chart} />));

  expect(host.textContent).toContain('Interval');
  expect(host.textContent).toContain('Zonation');
  expect(host.textContent).toContain('All zones');
  await act(async () => root.unmount());
});

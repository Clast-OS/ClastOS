import { create } from 'zustand';

import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults';
import { createChartSlice } from './crossplotStore.chartSlice';
import { createDatasetSlice } from './crossplotStore.datasetSlice';
import { createFetchSlice } from './crossplotStore.fetchSlice';
import { createFilterSlice } from './crossplotStore.filterSlice';
import { createGroupSlice } from './crossplotStore.groupSlice';
import { createSelectionSlice } from './crossplotStore.selectionSlice';
import { createTrendlineSlice } from './crossplotStore.trendlineSlice';
import type { CrossplotState } from './crossplotStore.types';

const initialChart = CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot 1');

export const useCrossplotStore = create<CrossplotState>()((...args) => ({
  charts: [initialChart], activeChartId: initialChart.chartId, crossplotData: new Map(),
  crossplotLoading: {}, crossplotError: {}, distributionStats: new Map(),
  selectionTool: 'pan', selectionColor: 'var(--color-error)', selectionAction: 'add',
  ...createSelectionSlice(...args), ...createChartSlice(...args), ...createDatasetSlice(...args),
  ...createFilterSlice(...args), ...createGroupSlice(...args), ...createTrendlineSlice(...args),
  ...createFetchSlice(...args),
}));

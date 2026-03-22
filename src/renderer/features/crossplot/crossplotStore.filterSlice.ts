import type { StateCreator } from 'zustand';

import type { CrossplotState } from './crossplotStore.types';

type FilterSlice = Pick<CrossplotState, 'addFilter' | 'removeFilter' | 'updateFilter'>;

export const createFilterSlice: StateCreator<CrossplotState, [], [], FilterSlice> = (set, get) => ({
  addFilter: (chartId, filter) => {
    set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, filters: [...chart.filters, filter] } : chart) }));
    void get().fetchData(chartId);
  },
  updateFilter: (chartId, filterId, updates) => {
    set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, filters: chart.filters.map((filter) => filter.filterId === filterId ? { ...filter, ...updates } : filter) } : chart) }));
    void get().fetchData(chartId, { silent: true });
  },
  removeFilter: (chartId, filterId) => {
    set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, filters: chart.filters.filter((filter) => filter.filterId !== filterId) } : chart) }));
    void get().fetchData(chartId, { silent: true });
  },
});

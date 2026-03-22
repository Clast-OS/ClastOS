import debounce from 'lodash/debounce';
import type { StateCreator } from 'zustand';

import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults';
import type { CrossplotState } from './crossplotStore.types';

type ChartSlice = Pick<CrossplotState, 'addChart' | 'removeChart' | 'setActiveChart' | 'updateChart'>;

export const createChartSlice: StateCreator<CrossplotState, [], [], ChartSlice> = (set, get) => {
  const debouncedFetch = debounce(async (chartId: string) => get().fetchData(chartId), 300);
  return {
    addChart: (config) => {
      const chart = { ...config, chartId: CROSSPLOT_STORE_DEFAULTS.createChartId() };
      set((state) => ({ charts: [...state.charts, chart] }));
      return chart.chartId;
    },
    removeChart: (chartId) => set((state) => ({
      charts: state.charts.filter((chart) => chart.chartId !== chartId),
      crossplotData: new Map(Array.from(state.crossplotData).filter(([key]) => key !== chartId)),
      distributionStats: new Map(Array.from(state.distributionStats).filter(([key]) => key !== chartId)),
    })),
    setActiveChart: (chartId) => set({ activeChartId: chartId }),
    updateChart: (chartId, updates) => {
      set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, ...updates } : chart) }));
      const chart = get().charts.find((item) => item.chartId === chartId);
      if (chart && (updates.xCurve !== undefined || updates.yCurve !== undefined || updates.datasets !== undefined)) void debouncedFetch(chartId);
    },
  };
};

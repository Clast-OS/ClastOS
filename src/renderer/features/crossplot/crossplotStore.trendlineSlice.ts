import type { StateCreator } from 'zustand';

import type { CrossplotState } from './crossplotStore.types';

type TrendlineSlice = Pick<CrossplotState, 'addTrendline' | 'removeTrendline' | 'updateTrendline'>;

export const createTrendlineSlice: StateCreator<CrossplotState, [], [], TrendlineSlice> = (set) => ({
  addTrendline: (chartId, trendline) => set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, trendlines: [...chart.trendlines, trendline] } : chart) })),
  updateTrendline: (chartId, trendlineId, updates) => set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, trendlines: chart.trendlines.map((trendline) => trendline.trendlineId === trendlineId ? { ...trendline, ...updates } : trendline) } : chart) })),
  removeTrendline: (chartId, trendlineId) => set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, trendlines: chart.trendlines.filter((trendline) => trendline.trendlineId !== trendlineId) } : chart) })),
});

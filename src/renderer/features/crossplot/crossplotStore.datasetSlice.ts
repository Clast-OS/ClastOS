import type { StateCreator } from 'zustand';

import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults';
import type { CrossplotState } from './crossplotStore.types';

type DatasetSlice = Pick<CrossplotState, 'addDataset' | 'removeDataset' | 'toggleDatasetVisibility'>;

export const createDatasetSlice: StateCreator<CrossplotState, [], [], DatasetSlice> = (set, get) => ({
  addDataset: (chartId, dataset) => {
    set((state) => ({
      charts: state.charts.map((chart) => {
        if (chart.chartId !== chartId) return chart;
        const existing = chart.datasets.find((item) => item.wellId === dataset.wellId);
        if (existing) return { ...chart, datasets: chart.datasets.map((item) => item.wellId === dataset.wellId ? { ...item, ...dataset } : item) };
        const color = dataset.color || CROSSPLOT_STORE_DEFAULTS.wellPalette[chart.datasets.length % CROSSPLOT_STORE_DEFAULTS.wellPalette.length];
        return { ...chart, datasets: [...chart.datasets, { ...dataset, color }] };
      }),
    }));
    void get().fetchData(chartId);
  },
  removeDataset: (chartId, wellId) => {
    set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, datasets: chart.datasets.filter((item) => item.wellId !== wellId) } : chart) }));
    void get().fetchData(chartId);
  },
  toggleDatasetVisibility: (chartId, wellId) => {
    set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, datasets: chart.datasets.map((item) => item.wellId === wellId ? { ...item, visible: !item.visible } : item) } : chart) }));
    void get().fetchData(chartId, { silent: true });
  },
});

import type { StateCreator } from 'zustand';

import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults';
import type { CrossplotState } from './crossplotStore.types';

type DatasetSlice = Pick<CrossplotState, 'addDataset' | 'removeDataset' | 'toggleDatasetVisibility'>;

export const createDatasetSlice: StateCreator<CrossplotState, [], [], DatasetSlice> = (set, get) => ({
  addDataset: (chartId, dataset) => {
    set((state) => ({
      charts: state.charts.map((chart) => {
        if (chart.chartId !== chartId) return chart;
        const existing = chart.datasets.find((item) => item.selectionId === dataset.selectionId);
        if (existing) {
          return {
            ...chart,
            datasets: chart.datasets.map((item) => item.selectionId === dataset.selectionId ? { ...item, ...dataset } : item),
          };
        }
        const color = dataset.color || CROSSPLOT_STORE_DEFAULTS.wellPalette[chart.datasets.length % CROSSPLOT_STORE_DEFAULTS.wellPalette.length];
        return { ...chart, datasets: [...chart.datasets, { ...dataset, color }] };
      }),
    }));
    void get().fetchData(chartId);
  },
  removeDataset: (chartId, selectionId) => {
    set((state) => ({
      charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, datasets: chart.datasets.filter((item) => item.selectionId !== selectionId) } : chart),
    }));
    void get().fetchData(chartId);
  },
  toggleDatasetVisibility: (chartId, selectionId) => {
    set((state) => ({
      charts: state.charts.map((chart) => chart.chartId === chartId ? {
        ...chart,
        datasets: chart.datasets.map((item) => item.selectionId === selectionId ? { ...item, visible: !item.visible } : item),
      } : chart),
    }));
    void get().fetchData(chartId, { silent: true });
  },
});

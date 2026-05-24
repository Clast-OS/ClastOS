import type { StateCreator } from 'zustand';

import { resolveCrossplotWellColor } from './resolveCrossplotWellColor';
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
            datasets: chart.datasets.map((item) => item.selectionId === dataset.selectionId ? { ...item, ...dataset, color: dataset.color || item.color } : item),
          };
        }
        const color = dataset.color || resolveCrossplotWellColor(chart.datasets, dataset.wellId);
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

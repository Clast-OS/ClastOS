import type { StateCreator } from 'zustand';

import { useAppStore } from '../../shared/stores/appStore';

import { buildCrossplotUrls } from './crossplotStore.fetchUrls';
import type { CrossplotState } from './crossplotStore.types';

type FetchSlice = Pick<CrossplotState, 'fetchData'>;

export const createFetchSlice: StateCreator<CrossplotState, [], [], FetchSlice> = (set, get) => ({
  fetchData: async (chartId, options = {}) => {
    const chart = get().charts.find((item) => item.chartId === chartId);
    const port = useAppStore.getState().backendPort;
    if (!chart || !chart.xCurve || !chart.yCurve || chart.datasets.length === 0 || !port) return;
    if (!options.silent) set((state) => ({ crossplotLoading: { ...state.crossplotLoading, [chartId]: true }, crossplotError: { ...state.crossplotError, [chartId]: null } }));
    const { dataUrl, mineralUrl, visibleWellIds } = buildCrossplotUrls(chart, port);
    if (!visibleWellIds) return void set((state) => ({ crossplotLoading: { ...state.crossplotLoading, [chartId]: false } }));
    try {
      const response = await fetch(dataUrl);
      if (!response.ok) return void set((state) => ({ crossplotLoading: { ...state.crossplotLoading, [chartId]: false }, crossplotError: { ...state.crossplotError, [chartId]: `API Error: ${response.status}` } }));
      const data = await response.json();
      if (chart.xCurve && chart.yCurve) {
        try {
          const mineralResponse = await fetch(mineralUrl);
          if (mineralResponse.ok) data.mineral_lines = (await mineralResponse.json()).lines;
        } catch (error) {
          console.warn('Mineral lines fetch failed', error);
        }
      }
      set((state) => ({ crossplotData: new Map(state.crossplotData).set(chartId, data), crossplotLoading: { ...state.crossplotLoading, [chartId]: false } }));
    } catch (error) {
      set((state) => ({ crossplotLoading: { ...state.crossplotLoading, [chartId]: false }, crossplotError: { ...state.crossplotError, [chartId]: error instanceof Error ? error.message : 'Fetch failed' } }));
    }
  },
});

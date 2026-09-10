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
      set((state) => ({ crossplotData: new Map(state.crossplotData).set(chartId, data), crossplotLoading: { ...state.crossplotLoading, [chartId]: false } }));
      if (chart.showMineralLines) {
        void fetchMineralLines(chartId, mineralUrl, set);
      }
    } catch (error) {
      set((state) => ({ crossplotLoading: { ...state.crossplotLoading, [chartId]: false }, crossplotError: { ...state.crossplotError, [chartId]: error instanceof Error ? error.message : 'Fetch failed' } }));
    }
  },
});

async function fetchMineralLines(
  chartId: string,
  mineralUrl: string,
  set: Parameters<StateCreator<CrossplotState>>[0],
) {
  try {
    const mineralResponse = await fetch(mineralUrl);
    if (!mineralResponse.ok) return;
    const mineralData = await mineralResponse.json();
    set((state) => {
      const current = state.crossplotData.get(chartId);
      if (!current) return state;
      return { crossplotData: new Map(state.crossplotData).set(chartId, { ...current, mineral_lines: mineralData.lines }) };
    });
  } catch (error) {
    console.warn('Mineral lines fetch failed', error);
  }
}

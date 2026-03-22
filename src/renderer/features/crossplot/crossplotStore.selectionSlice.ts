import type { StateCreator } from 'zustand';

import type { CrossplotState } from './crossplotStore.types';

type SelectionSlice = Pick<CrossplotState, 'setSelectionAction' | 'setSelectionColor' | 'setSelectionTool' | 'updateDistributionStats'>;

export const createSelectionSlice: StateCreator<CrossplotState, [], [], SelectionSlice> = (set) => ({
  updateDistributionStats: (chartId, stats) => set((state) => ({
    distributionStats: new Map(state.distributionStats).set(chartId, stats),
  })),
  setSelectionTool: (tool) => set({ selectionTool: tool }),
  setSelectionColor: (color) => set({ selectionColor: color }),
  setSelectionAction: (action) => set({ selectionAction: action }),
});

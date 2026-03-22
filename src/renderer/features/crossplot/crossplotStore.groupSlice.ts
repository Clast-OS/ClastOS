import type { StateCreator } from 'zustand';

import type { CrossplotState } from './crossplotStore.types';

type GroupSlice = Pick<CrossplotState, 'addGroup' | 'removeGroup' | 'syncCategoricalGroup' | 'updateGroup'>;

export const createGroupSlice: StateCreator<CrossplotState, [], [], GroupSlice> = (set) => ({
  addGroup: (chartId, group) => set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, groups: [...chart.groups, group] } : chart) })),
  updateGroup: (chartId, groupId, updates) => set((state) => ({ charts: state.charts.map((chart) => chart.chartId === chartId ? { ...chart, groups: chart.groups.map((group) => group.groupId === groupId ? { ...group, ...updates } : group) } : chart) })),
  removeGroup: (chartId, groupId) => set((state) => {
    const chart = state.charts.find((item) => item.chartId === chartId);
    if (!chart) return state;
    const groups = chart.groups.filter((group) => group.groupId !== groupId).sort((left, right) => parseInt(left.groupId.split('_')[1] || '0') - parseInt(right.groupId.split('_')[1] || '0')).map((group, index) => ({ ...group, name: (index + 1).toString() }));
    return { charts: state.charts.map((item) => item.chartId === chartId ? { ...item, groups } : item) };
  }),
  syncCategoricalGroup: (chartId, color, ids) => set((state) => ({
    charts: state.charts.map((chart) => {
      if (chart.chartId !== chartId) return chart;
      const existing = chart.groups.find((group) => group.color === color);
      if (existing) return { ...chart, groups: chart.groups.map((group) => group.groupId === existing.groupId ? { ...group, depths: ids } : group) };
      return { ...chart, groups: [...chart.groups, { groupId: crypto.randomUUID(), name: `Group ${chart.groups.length + 1}`, color, depths: ids, visible: true }] };
    }),
  })),
});

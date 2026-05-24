import type {
  CrossplotConfig,
  CrossplotData,
  CrossplotDataset,
  CrossplotFilter,
  CrossplotGroup,
  CrossplotSelectionTool,
  CrossplotTrendline,
  DistributionStats,
} from './types';

export interface CrossplotState {
  charts: CrossplotConfig[]; activeChartId: string | null;
  crossplotData: Map<string, CrossplotData>;
  crossplotLoading: Record<string, boolean>;
  crossplotError: Record<string, string | null>;
  distributionStats: Map<string, DistributionStats>;
  selectionTool: CrossplotSelectionTool; selectionColor: string; selectionAction: 'add' | 'remove';
  addChart: (config: Omit<CrossplotConfig, 'chartId'>) => string;
  removeChart: (chartId: string) => void; setActiveChart: (chartId: string) => void;
  updateChart: (chartId: string, updates: Partial<CrossplotConfig>) => void;
  addDataset: (chartId: string, dataset: CrossplotDataset) => void;
  removeDataset: (chartId: string, selectionId: string) => void;
  toggleDatasetVisibility: (chartId: string, selectionId: string) => void;
  addFilter: (chartId: string, filter: CrossplotFilter) => void;
  updateFilter: (chartId: string, filterId: string, updates: Partial<CrossplotFilter>) => void;
  removeFilter: (chartId: string, filterId: string) => void;
  addGroup: (chartId: string, group: CrossplotGroup) => void;
  updateGroup: (chartId: string, groupId: string, updates: Partial<CrossplotGroup>) => void;
  removeGroup: (chartId: string, groupId: string) => void; syncCategoricalGroup: (chartId: string, color: string, ids: string[]) => void;
  addTrendline: (chartId: string, trendline: CrossplotTrendline) => void;
  updateTrendline: (chartId: string, trendlineId: string, updates: Partial<CrossplotTrendline>) => void;
  removeTrendline: (chartId: string, trendlineId: string) => void;
  updateDistributionStats: (chartId: string, stats: DistributionStats) => void;
  setSelectionTool: (tool: CrossplotSelectionTool) => void;
  setSelectionColor: (color: string) => void; setSelectionAction: (action: 'add' | 'remove') => void;
  fetchData: (chartId: string, options?: { silent?: boolean }) => Promise<void>;
}

import debounce from 'lodash/debounce';
import { create } from 'zustand';

import { useAppStore } from '../../shared/stores/appStore';
import { cloneHistogramConfig } from './histogramConfig';
import { buildHistogramUrl } from './histogramStore.fetchUrl';
import type { HistogramConfig, HistogramData } from './types';
import type { CrossplotDataset, CrossplotFilter } from '../crossplot/types';

interface HistogramDocumentState {
  config: HistogramConfig;
  data: HistogramData | null;
  loading: boolean;
  error: string | null;
}

interface HistogramState {
  documents: Record<string, HistogramDocumentState>;
  initDocument: (documentId: string, config?: Partial<HistogramConfig>) => void;
  replaceConfig: (documentId: string, config: Partial<HistogramConfig>) => void;
  updateConfig: (documentId: string, updates: Partial<HistogramConfig>, options?: { refetch?: boolean; silent?: boolean }) => void;
  addDataset: (documentId: string, dataset: CrossplotDataset) => void;
  removeDataset: (documentId: string, selectionId: string) => void;
  addFilter: (documentId: string, filter: CrossplotFilter) => void;
  updateFilter: (documentId: string, filterId: string, updates: Partial<CrossplotFilter>) => void;
  removeFilter: (documentId: string, filterId: string) => void;
  fetchData: (documentId: string, options?: { silent?: boolean }) => Promise<void>;
}

const debouncedFetchers = new Map<string, ReturnType<typeof debounce>>();

const shouldFetch = (config: HistogramConfig, port: number | null) => (
  !!port
  && !!config.curve
  && config.datasets.some((dataset) => dataset.visible)
);

export const useHistogramStore = create<HistogramState>()((set, get) => ({
  documents: {},
  initDocument: (documentId, config) => set((state) => (
    state.documents[documentId]
      ? state
      : { documents: { ...state.documents, [documentId]: { config: cloneHistogramConfig(config), data: null, loading: false, error: null } } }
  )),
  replaceConfig: (documentId, config) => set((state) => {
    const current = state.documents[documentId];
    if (!current) return state;
    return { documents: { ...state.documents, [documentId]: { ...current, config: cloneHistogramConfig(config) } } };
  }),
  updateConfig: (documentId, updates, options) => {
    set((state) => {
      const current = state.documents[documentId];
      if (!current) return state;
      return { documents: { ...state.documents, [documentId]: { ...current, config: { ...current.config, ...updates } } } };
    });
    if (!options?.refetch) return;
    const fetcher = debouncedFetchers.get(documentId) ?? debounce(
      (targetDocumentId: string, silent: boolean) => void get().fetchData(targetDocumentId, { silent }),
      150,
    );
    debouncedFetchers.set(documentId, fetcher);
    fetcher(documentId, options.silent ?? true);
  },
  addDataset: (documentId, dataset) => set((state) => {
    const current = state.documents[documentId];
    if (!current) return state;
    const datasets = current.config.datasets.filter((item) => item.selectionId !== dataset.selectionId);
    return { documents: { ...state.documents, [documentId]: { ...current, config: { ...current.config, datasets: [...datasets, dataset] } } } };
  }),
  removeDataset: (documentId, selectionId) => set((state) => {
    const current = state.documents[documentId];
    if (!current) return state;
    return {
      documents: {
        ...state.documents,
        [documentId]: {
          ...current,
          config: { ...current.config, datasets: current.config.datasets.filter((dataset) => dataset.selectionId !== selectionId) },
        },
      },
    };
  }),
  addFilter: (documentId, filter) => set((state) => {
    const current = state.documents[documentId];
    if (!current) return state;
    return { documents: { ...state.documents, [documentId]: { ...current, config: { ...current.config, filters: [...current.config.filters, filter] } } } };
  }),
  updateFilter: (documentId, filterId, updates) => set((state) => {
    const current = state.documents[documentId];
    if (!current) return state;
    return {
      documents: {
        ...state.documents,
        [documentId]: {
          ...current,
          config: {
            ...current.config,
            filters: current.config.filters.map((filter) => filter.filterId === filterId ? { ...filter, ...updates } : filter),
          },
        },
      },
    };
  }),
  removeFilter: (documentId, filterId) => set((state) => {
    const current = state.documents[documentId];
    if (!current) return state;
    return {
      documents: {
        ...state.documents,
        [documentId]: {
          ...current,
          config: { ...current.config, filters: current.config.filters.filter((filter) => filter.filterId !== filterId) },
        },
      },
    };
  }),
  fetchData: async (documentId, options = {}) => {
    const document = get().documents[documentId];
    const port = useAppStore.getState().backendPort;
    if (!document || !shouldFetch(document.config, port)) return;
    const { url, visibleWellIds } = buildHistogramUrl(document.config, port as number);
    if (visibleWellIds.length === 0) {
      set((state) => ({
        documents: {
          ...state.documents,
          [documentId]: { ...state.documents[documentId], data: null, loading: false, error: null },
        },
      }));
      return;
    }
    if (!options.silent) {
      set((state) => ({
        documents: {
          ...state.documents,
          [documentId]: { ...state.documents[documentId], loading: true, error: null },
        },
      }));
    }
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`API Error: ${response.status}`);
      const data = await response.json() as HistogramData;
      set((state) => ({
        documents: {
          ...state.documents,
          [documentId]: { ...state.documents[documentId], data, loading: false, error: null },
        },
      }));
    } catch (error) {
      set((state) => ({
        documents: {
          ...state.documents,
          [documentId]: {
            ...state.documents[documentId],
            loading: false,
            error: error instanceof Error ? error.message : 'Fetch failed',
          },
        },
      }));
    }
  },
}));

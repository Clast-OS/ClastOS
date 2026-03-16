import { create } from 'zustand';
import debounce from 'lodash/debounce';
import { fetchBackendJson } from '../lib/backendClient';
import type {
    CrossplotConfig,
    CrossplotData,
    CrossplotDataset,
    CrossplotFilter,
    CrossplotTrendline,
} from '../types/crossplot';

const WELL_PALETTE = [
    '#10B981',
    '#3B82F6',
    '#F59E0B',
    '#EF4444',
    '#8B5CF6',
    '#06B6D4',
    '#EC4899',
    '#84CC16',
];

const createChartId = () => {
    const cryptoRef = globalThis.crypto as Crypto | undefined;
    if (cryptoRef?.randomUUID) {
        return cryptoRef.randomUUID();
    }
    return `chart_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

const createDefaultChart = (name: string): CrossplotConfig => ({
    chartId: createChartId(),
    name,
    datasets: [],
    xCurve: null,
    yCurve: null,
    colorCurve: null,
    xLog: false,
    yLog: false,
    xReversed: false,
    yReversed: false,
    colorBy: 'well',
    colorRamp: 'blue_red',
    colorMin: null,
    colorMax: null,
    filters: [],
    trendlines: [],
    pointSize: 3,
    showXHist: true,
    showYHist: true,
    hasY2: false,
    showCoreData: false,
    pointShape: 'Circle',
    filteredOpacity: 15,
    pointBorder: 'None',
    borderColor: 'Auto',
});

interface AnalysisState {
    charts: CrossplotConfig[];
    activeChartId: string | null;
    crossplotData: Map<string, CrossplotData>;
    crossplotLoading: Record<string, boolean>;
    crossplotError: Record<string, string | null>;
    addChart: (config: Omit<CrossplotConfig, 'chartId'>) => string;
    removeChart: (chartId: string) => void;
    setActiveChart: (chartId: string) => void;
    updateChart: (chartId: string, updates: Partial<CrossplotConfig>) => void;
    addDataset: (chartId: string, dataset: CrossplotDataset) => void;
    removeDataset: (chartId: string, wellId: string) => void;
    toggleDatasetVisibility: (chartId: string, wellId: string) => void;
    addFilter: (chartId: string, filter: CrossplotFilter) => void;
    updateFilter: (chartId: string, filterId: string, updates: Partial<CrossplotFilter>) => void;
    removeFilter: (chartId: string, filterId: string) => void;
    addTrendline: (chartId: string, trendline: CrossplotTrendline) => void;
    updateTrendline: (chartId: string, trendlineId: string, updates: Partial<CrossplotTrendline>) => void;
    removeTrendline: (chartId: string, trendlineId: string) => void;
    fetchData: (chartId: string) => Promise<void>;
}

export const useAnalysisStore = create<AnalysisState>((set, get) => {
    const initialChart = createDefaultChart('Crossplot 1');
    const debouncedFetch = debounce(async (chartId: string) => {
        const chart = get().charts.find((item) => item.chartId === chartId);
        if (!chart) {
            return;
        }
        if (!chart.datasets.length || !chart.xCurve || !chart.yCurve) {
            set((state) => ({
                crossplotData: new Map(state.crossplotData).set(chartId, {
                    wells: [],
                    points: [],
                    total_points: 0,
                    x_range: { min: null, max: null },
                    y_range: { min: null, max: null },
                    c_range: { min: null, max: null },
                    ambiguous_matches: [],
                }),
            }));
            return;
        }

        const wellIds = Array.from(new Set(chart.datasets.map((item) => item.wellId)));
        const datasetIds = chart.datasets.every((item) => item.datasetId)
            ? chart.datasets.map((item) => item.datasetId).filter(Boolean)
            : [];

        const query = new URLSearchParams();
        query.set('well_ids', wellIds.join(','));
        if (datasetIds.length) {
            query.set('dataset_ids', datasetIds.join(','));
        }
        query.set('x_curve', chart.xCurve);
        query.set('y_curve', chart.yCurve);
        if (chart.colorCurve) {
            query.set('color_curve', chart.colorCurve);
        }
        if (chart.filters.length) {
            query.set('filters', JSON.stringify(chart.filters));
        }

        set((state) => ({
            crossplotLoading: { ...state.crossplotLoading, [chartId]: true },
            crossplotError: { ...state.crossplotError, [chartId]: null },
        }));

        try {
            const data = await fetchBackendJson<CrossplotData>(`/crossplot/data?${query.toString()}`);
            if (chart.xCurve && chart.yCurve) {
                const mineralQuery = new URLSearchParams();
                mineralQuery.set('x_curve', chart.xCurve);
                mineralQuery.set('y_curve', chart.yCurve);
                const mineral = await fetchBackendJson<{ lines: any[] }>(`/crossplot/mineral-lines?${mineralQuery.toString()}`);
                data.mineral_lines = mineral.lines;
            }
            set((state) => ({
                crossplotData: new Map(state.crossplotData).set(chartId, data),
                crossplotLoading: { ...state.crossplotLoading, [chartId]: false },
            }));
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to load crossplot data';
            set((state) => ({
                crossplotLoading: { ...state.crossplotLoading, [chartId]: false },
                crossplotError: { ...state.crossplotError, [chartId]: message },
            }));
        }
    }, 300);

    return {
        charts: [initialChart],
        activeChartId: initialChart.chartId,
        crossplotData: new Map(),
        crossplotLoading: {},
        crossplotError: {},
        addChart: (config) => {
            const chart = { ...config, chartId: createChartId() };
            set((state) => ({ charts: [...state.charts, chart] }));
            return chart.chartId;
        },
        removeChart: (chartId) => {
            set((state) => ({
                charts: state.charts.filter((chart) => chart.chartId !== chartId),
                crossplotData: new Map(Array.from(state.crossplotData).filter(([key]) => key !== chartId)),
            }));
        },
        setActiveChart: (chartId) => set({ activeChartId: chartId }),
        updateChart: (chartId, updates) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId ? { ...chart, ...updates } : chart,
                ),
            }));
            void debouncedFetch(chartId);
        },
        addDataset: (chartId, dataset) => {
            set((state) => {
                const charts = state.charts.map((chart) => {
                    if (chart.chartId !== chartId) {
                        return chart;
                    }
                    const existing = chart.datasets.find((item) => item.wellId === dataset.wellId);
                    if (existing) {
                        return {
                            ...chart,
                            datasets: chart.datasets.map((item) =>
                                item.wellId === dataset.wellId ? { ...item, ...dataset } : item,
                            ),
                        };
                    }
                    const color = dataset.color || WELL_PALETTE[chart.datasets.length % WELL_PALETTE.length];
                    return {
                        ...chart,
                        datasets: [...chart.datasets, { ...dataset, color }],
                    };
                });
                return { charts };
            });
            void debouncedFetch(chartId);
        },
        removeDataset: (chartId, wellId) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? { ...chart, datasets: chart.datasets.filter((item) => item.wellId !== wellId) }
                        : chart,
                ),
            }));
            void debouncedFetch(chartId);
        },
        toggleDatasetVisibility: (chartId, wellId) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? {
                            ...chart,
                            datasets: chart.datasets.map((item) =>
                                item.wellId === wellId ? { ...item, visible: !item.visible } : item,
                            ),
                        }
                        : chart,
                ),
            }));
        },
        addFilter: (chartId, filter) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId ? { ...chart, filters: [...chart.filters, filter] } : chart,
                ),
            }));
            void debouncedFetch(chartId);
        },
        updateFilter: (chartId, filterId, updates) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? {
                            ...chart,
                            filters: chart.filters.map((filter) =>
                                filter.filterId === filterId ? { ...filter, ...updates } : filter,
                            ),
                        }
                        : chart,
                ),
            }));
            void debouncedFetch(chartId);
        },
        removeFilter: (chartId, filterId) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? { ...chart, filters: chart.filters.filter((filter) => filter.filterId !== filterId) }
                        : chart,
                ),
            }));
            void debouncedFetch(chartId);
        },
        addTrendline: (chartId, trendline) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? { ...chart, trendlines: [...chart.trendlines, trendline] }
                        : chart,
                ),
            }));
        },
        updateTrendline: (chartId, trendlineId, updates) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? {
                            ...chart,
                            trendlines: chart.trendlines.map((trendline) =>
                                trendline.trendlineId === trendlineId ? { ...trendline, ...updates } : trendline,
                            ),
                        }
                        : chart,
                ),
            }));
        },
        removeTrendline: (chartId, trendlineId) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? { ...chart, trendlines: chart.trendlines.filter((t) => t.trendlineId !== trendlineId) }
                        : chart,
                ),
            }));
        },
        fetchData: async (chartId) => {
            await debouncedFetch(chartId);
        },
    };
});

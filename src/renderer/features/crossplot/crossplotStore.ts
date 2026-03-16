import { create } from 'zustand';
import debounce from 'lodash/debounce';
import { useAppStore } from '../../stores/appStore';
import type {
    CrossplotConfig,
    CrossplotData,
    CrossplotDataset,
    CrossplotFilter,
    CrossplotTrendline,
} from './types';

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

interface CrossplotState {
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

export const useCrossplotStore = create<CrossplotState>((set, get) => {
    const initialChart = createDefaultChart('Crossplot 1');
    
    const debouncedFetch = debounce(async (chartId: string) => {
        await get().fetchData(chartId);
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
            const chart = get().charts.find(c => c.chartId === chartId);
            if (chart && (updates.xCurve !== undefined || updates.yCurve !== undefined || updates.datasets !== undefined)) {
                void debouncedFetch(chartId);
            }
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
            // According to fix condition: axis triggers should reload data
            void get().fetchData(chartId);
        },
        removeDataset: (chartId, wellId) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? { ...chart, datasets: chart.datasets.filter((item) => item.wellId !== wellId) }
                        : chart,
                ),
            }));
            void get().fetchData(chartId);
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
            void get().fetchData(chartId);
        },
        addFilter: (chartId, filter) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId ? { ...chart, filters: [...chart.filters, filter] } : chart,
                ),
            }));
            void get().fetchData(chartId);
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
            void get().fetchData(chartId);
        },
        removeFilter: (chartId, filterId) => {
            set((state) => ({
                charts: state.charts.map((chart) =>
                    chart.chartId === chartId
                        ? { ...chart, filters: chart.filters.filter((filter) => filter.filterId !== filterId) }
                        : chart,
                ),
            }));
            void get().fetchData(chartId);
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
            const chart = get().charts.find(c => c.chartId === chartId);
            
            console.log('[crossplot] fetchData called', { 
                chartId, 
                xCurve: chart?.xCurve, 
                yCurve: chart?.yCurve, 
                datasets: chart?.datasets?.length 
            });

            if (!chart || !chart.xCurve || !chart.yCurve) return;
            if (chart.datasets.length === 0) return;

            const port = useAppStore.getState().backendPort;
            if (!port) return;

            set(state => ({
                crossplotLoading: { ...state.crossplotLoading, [chartId]: true },
                crossplotError: { ...state.crossplotError, [chartId]: null }
            }));

            const wellIds = chart.datasets
                .filter(d => d.visible)
                .map(d => d.wellId)
                .join(',');
            
            if (!wellIds) {
                set(state => ({
                    crossplotLoading: { ...state.crossplotLoading, [chartId]: false }
                }));
                return;
            }

            const url = `http://127.0.0.1:${port}/crossplot/data` +
                `?well_ids=${wellIds}` +
                `&x_curve=${encodeURIComponent(chart.xCurve.curveId)}` +
                `&y_curve=${encodeURIComponent(chart.yCurve.curveId)}`;
            
            console.log('[crossplot] fetching:', url);

            if (chart.colorCurve) {
                // url += `&color_curve=${encodeURIComponent(chart.colorCurve.curveId)}`;
            }

            try {
                const res = await fetch(url);
                console.log('[crossplot] response status:', res.status);

                if (!res.ok) {
                    const errorText = await res.text();
                    console.error('[crossplot] API error:', res.status, errorText);
                    set(state => ({
                        crossplotLoading: { ...state.crossplotLoading, [chartId]: false },
                        crossplotError: { ...state.crossplotError, [chartId]: `API Error: ${res.status}` }
                    }));
                    return;
                }

                const data = await res.json();
                console.log('[crossplot] data received:',
                    data?.points?.length ?? 'no points field',
                    'total_points:', data?.total_points,
                    'wells:', data?.wells?.length
                );

                // Keep mineral lines if possible
                if (chart.xCurve && chart.yCurve) {
                    const mineralUrl = `http://127.0.0.1:${port}/crossplot/mineral-lines?x_curve=${encodeURIComponent(chart.xCurve.curveId)}&y_curve=${encodeURIComponent(chart.yCurve.curveId)}`;
                    try {
                        const mRes = await fetch(mineralUrl);
                        if (mRes.ok) {
                            const mData = await mRes.json();
                            data.mineral_lines = mData.lines;
                        }
                    } catch (me) {
                        console.warn('Mineral lines fetch failed', me);
                    }
                }

                set(state => ({
                    crossplotData: new Map(state.crossplotData).set(chartId, data),
                    crossplotLoading: { ...state.crossplotLoading, [chartId]: false }
                }));

                console.log('[crossplot] store updated');
            } catch (e) {
                console.error('[crossplot] fetch threw:', e);
                set(state => ({
                    crossplotLoading: { ...state.crossplotLoading, [chartId]: false },
                    crossplotError: { ...state.crossplotError, [chartId]: e instanceof Error ? e.message : 'Fetch failed' }
                }));
            }
        },
    };
});

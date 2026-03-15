import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, Search, X } from 'lucide-react';
import { CrossplotEngine } from '../canvas/CrossplotEngine';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME, WELL_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload, type WellDragPayload } from '../canvas/dragPayload';
import { fetchBackendJson } from '../lib/backendClient';
import { useAnalysisStore } from '../stores/analysisStore';
import type {
    CrossplotConfig,
    CrossplotData,
    CrossplotDataset,
    CrossplotFilter,
    CrossplotFilterCondition,
    CrossplotTrendline,
} from '../types/crossplot';

interface ResolveCurveMatch {
    well_id: string;
    well_name: string;
    curve_id: string;
    curve_name: string;
    curve_name_original?: string | null;
    unit: string;
    point_count: number;
    resolved_via: string;
    display_name: string;
    pwls_property?: string | null;
    quantity_type?: string | null;
}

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

const TRENDLINE_COLORS: Record<string, string> = {
    linear: '#FBBF24',
    polynomial2: '#60A5FA',
    polynomial3: '#A78BFA',
    power_law: '#34D399',
    exponential: '#F87171',
    logarithmic: '#FCD34D',
    random_forest: '#FB923C',
    gaussian_process: '#E879F9',
    gradient_boosting: '#4ADE80',
    pickett: '#94A3B8',
};

const buildFilterLabel = (filter: CrossplotFilter): string => {
    if (filter.type === 'depth_range' && filter.depthFrom !== undefined && filter.depthTo !== undefined) {
        return `Depth ${filter.depthFrom} - ${filter.depthTo}`;
    }
    if (filter.type === 'formation') {
        return `Formation: ${(filter.formationNames || []).join(', ') || 'Select formation'}`;
    }
    if (filter.type === 'cluster') {
        return `Cluster ${filter.clusterIds?.join(', ') || ''}`.trim();
    }
    if (filter.type === 'well') {
        return `Well filter (${filter.wellIds?.length || 0})`;
    }
    if (filter.type === 'curve_expression') {
        const conditions = filter.conditions || [];
        const formatted = conditions
            .map((cond) => `${cond.operator} ${cond.value}${cond.value2 ? ` and ${cond.value2}` : ''}`)
            .join(' ');
        return `${filter.label || 'Curve expression'} ${formatted}`.trim();
    }
    return filter.label || 'Filter';
};

const axisDefaults = (quantityType?: string | null, axis: 'x' | 'y') => {
    const lower = quantityType || '';
    const isResistivity = lower.includes('resistivity');
    const isNeutron = lower === 'neutron_porosity';
    const isSonic = lower.includes('dt') || lower.includes('sonic');
    const isDensity = lower === 'bulk_density';

    return {
        log: isResistivity,
        reversed: axis === 'x' ? isNeutron || isSonic : isDensity || isSonic,
    };
};

const CurveSearchSelect: React.FC<{
    wellIds: string[];
    valueLabel?: string;
    placeholder: string;
    onSelect: (match: ResolveCurveMatch) => void;
}> = ({ wellIds, valueLabel, placeholder, onSelect }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<ResolveCurveMatch[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open || query.trim().length === 0 || wellIds.length === 0) {
            setResults([]);
            return;
        }
        let active = true;
        setLoading(true);
        const timeout = window.setTimeout(async () => {
            try {
                const response = await fetchBackendJson<{ matches: ResolveCurveMatch[] }>(
                    '/crossplot/resolve-curve',
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ well_ids: wellIds, term: query }),
                    },
                );
                if (active) {
                    setResults(response.matches || []);
                }
            } catch (err) {
                if (active) {
                    setResults([]);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }, 200);

        return () => {
            active = false;
            window.clearTimeout(timeout);
        };
    }, [query, open, wellIds]);

    const grouped = useMemo(() => {
        return results.reduce<Record<string, ResolveCurveMatch[]>>((acc, match) => {
            if (!acc[match.well_name]) {
                acc[match.well_name] = [];
            }
            acc[match.well_name].push(match);
            return acc;
        }, {});
    }, [results]);

    return (
        <div className="relative">
            <div className="flex items-center gap-2 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-3 py-2">
                <Search size={14} className="text-[#64748B]" />
                <input
                    className="flex-1 bg-transparent text-[12px] text-[#E5E7EB] font-jetbrains outline-none"
                    placeholder={placeholder}
                    value={open ? query : valueLabel || ''}
                    onFocus={() => {
                        setOpen(true);
                        setQuery('');
                    }}
                    onChange={(event) => setQuery(event.target.value)}
                />
            </div>
            {open && (
                <div className="absolute z-20 left-0 right-0 mt-2 bg-[#0F141B] border border-[#1E2530] rounded-[6px] max-h-[240px] overflow-y-auto">
                    {loading && (
                        <div className="px-3 py-2 text-[11px] text-[#64748B] font-inter">Searching...</div>
                    )}
                    {!loading && results.length === 0 && (
                        <div className="px-3 py-2 text-[11px] text-[#64748B] font-inter">No matches</div>
                    )}
                    {Object.entries(grouped).map(([wellName, matches]) => (
                        <div key={wellName} className="border-t border-[#1E2530] first:border-t-0">
                            <div className="px-3 py-1 text-[10px] uppercase tracking-widest text-[#64748B] font-inter">{wellName}</div>
                            {matches.map((match) => (
                                <button
                                    key={match.curve_id}
                                    onClick={() => {
                                        onSelect(match);
                                        setOpen(false);
                                    }}
                                    className="w-full px-3 py-2 flex items-center justify-between hover:bg-[#161B22] text-left"
                                >
                                    <div>
                                        <div className="text-[12px] text-[#E5E7EB] font-jetbrains">{match.curve_name}</div>
                                        <div className="text-[10px] text-[#64748B] font-inter">{match.display_name} - {match.unit}</div>
                                    </div>
                                    <div className="text-[10px] text-[#94A3B8] font-jetbrains">{match.resolved_via}</div>
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const CrossplotCanvas: React.FC<{
    data: CrossplotData | null;
    config: CrossplotConfig | null;
    onHover: (point: any, screen: { x: number; y: number }) => void;
    onHoverOut: () => void;
    onSelectionChange: (count: number) => void;
}> = ({ data, config, onHover, onHoverOut, onSelectionChange }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<CrossplotEngine | null>(null);
    const hoverRef = useRef(onHover);
    const hoverOutRef = useRef(onHoverOut);
    const selectionRef = useRef(onSelectionChange);

    useEffect(() => {
        hoverRef.current = onHover;
        hoverOutRef.current = onHoverOut;
        selectionRef.current = onSelectionChange;
    }, [onHover, onHoverOut, onSelectionChange]);

    useEffect(() => {
        if (!containerRef.current) {
            return;
        }
        engineRef.current = new CrossplotEngine(containerRef.current, {
            onHover: (point, screen) => hoverRef.current(point, screen),
            onHoverOut: () => hoverOutRef.current(),
            onSelectionChange: (count) => selectionRef.current(count),
        });
        return () => {
            engineRef.current?.destroy();
            engineRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (engineRef.current && data && config) {
            engineRef.current.setData(data, config);
        }
    }, [data, config]);

    return (
        <div className="relative h-full w-full">
            <div ref={containerRef} className="absolute inset-0" />
        </div>
    );
};

const AnalysisView: React.FC = () => {
    const {
        charts,
        activeChartId,
        setActiveChart,
        addChart,
        updateChart,
        addDataset,
        removeDataset,
        toggleDatasetVisibility,
        addFilter,
        updateFilter,
        removeFilter,
        addTrendline,
        updateTrendline,
        removeTrendline,
        crossplotData,
        crossplotLoading,
        crossplotError,
    } = useAnalysisStore();

    const [activeTab, setActiveTab] = useState<'filters' | 'trendlines' | 'stats'>('filters');
    const [hoverPoint, setHoverPoint] = useState<any | null>(null);
    const [hoverPosition, setHoverPosition] = useState<{ x: number; y: number } | null>(null);
    const [selectionCount, setSelectionCount] = useState(0);
    const [dragOver, setDragOver] = useState(false);
    const [agentInput, setAgentInput] = useState('');
    const [agentProposal, setAgentProposal] = useState<any | null>(null);
    const [trendlineBusy, setTrendlineBusy] = useState<string | null>(null);

    const activeChart = charts.find((chart) => chart.chartId === (activeChartId || charts[0]?.chartId)) || charts[0];
    const activeData = activeChart ? crossplotData.get(activeChart.chartId) || null : null;

    useEffect(() => {
        if (!activeChartId && charts[0]) {
            setActiveChart(charts[0].chartId);
        }
    }, [activeChartId, charts, setActiveChart]);

    if (!activeChart) {
        return (
            <div className="flex-1 h-full bg-[#0D1117] flex items-center justify-center text-[#64748B] font-inter">
                No crossplots yet.
            </div>
        );
    }

    const handleAddChart = () => {
        const name = `Crossplot ${charts.length + 1}`;
        const { chartId: _ignore, ...rest } = activeChart;
        const chartId = addChart({ ...rest, name });
        setActiveChart(chartId);
    };

    const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setDragOver(false);
        if (!activeChart) {
            return;
        }

        const curvePayload = event.dataTransfer.getData(CURVE_DRAG_MIME);
        const datasetPayload = event.dataTransfer.getData(DATASET_DRAG_MIME);
        const wellPayload = event.dataTransfer.getData(WELL_DRAG_MIME);

        if (curvePayload) {
            const payload = JSON.parse(curvePayload) as CurveDragPayload;
            if (!activeChart.xCurve) {
                updateChart(activeChart.chartId, { xCurve: payload.curveId });
            } else if (!activeChart.yCurve) {
                updateChart(activeChart.chartId, { yCurve: payload.curveId });
            } else {
                updateChart(activeChart.chartId, { colorCurve: payload.curveId, colorBy: 'curve' });
            }
            return;
        }

        if (datasetPayload) {
            const payload = JSON.parse(datasetPayload) as DatasetDragPayload;
            const dataset: CrossplotDataset = {
                wellId: payload.wellId,
                wellName: payload.wellName,
                datasetId: payload.datasetId,
                datasetName: payload.datasetName,
                color: '',
                visible: true,
            };
            addDataset(activeChart.chartId, dataset);
            return;
        }

        if (wellPayload) {
            const payload = JSON.parse(wellPayload) as WellDragPayload;
            const dataset: CrossplotDataset = {
                wellId: payload.wellId,
                wellName: payload.wellName,
                datasetId: null,
                datasetName: 'All datasets',
                color: '',
                visible: true,
            };
            addDataset(activeChart.chartId, dataset);
        }
    };

    const resolveCurveSelect = (axis: 'x' | 'y') => (match: ResolveCurveMatch) => {
        if (!activeChart) {
            return;
        }
        const defaults = axisDefaults(match.quantity_type, axis);
        updateChart(activeChart.chartId, {
            ...(axis === 'x' ? { xCurve: match.curve_id, xLog: defaults.log, xReversed: defaults.reversed } : {}),
            ...(axis === 'y' ? { yCurve: match.curve_id, yLog: defaults.log, yReversed: defaults.reversed } : {}),
        });
    };

    const handleColorCurveSelect = (match: ResolveCurveMatch) => {
        if (!activeChart) {
            return;
        }
        updateChart(activeChart.chartId, { colorCurve: match.curve_id, colorBy: 'curve' });
    };

    const handleAddFilter = (type: CrossplotFilter['type']) => {
        if (!activeChart) {
            return;
        }
        const base: CrossplotFilter = {
            filterId: crypto.randomUUID(),
            type,
            label: '',
            enabled: true,
            logic: 'AND',
            inverted: false,
            color: null,
        };

        if (type === 'depth_range') {
            base.depthFrom = activeData?.points[0]?.depth ?? 0;
            base.depthTo = activeData?.points[activeData.points.length - 1]?.depth ?? 0;
        }
        if (type === 'curve_expression') {
            base.conditions = [{ operator: '<', value: 50, logic: 'AND' }];
        }
        if (type === 'formation') {
            base.formationNames = [];
        }
        if (type === 'cluster') {
            base.clusterIds = [];
        }
        if (type === 'well') {
            base.wellIds = activeChart.datasets.map((item) => item.wellId);
        }
        base.label = buildFilterLabel(base);
        addFilter(activeChart.chartId, base);
    };

    const handleAddTrendline = async (kind: string) => {
        if (!activeChart || !activeChart.xCurve || !activeChart.yCurve) {
            return;
        }
        setTrendlineBusy(kind);
        try {
            const applyTo = activeChart.filters.length ? 'filtered' : 'all';
            const isML = ['random_forest', 'gaussian_process', 'gradient_boosting'].includes(kind);
            const payload = isML
                ? {
                    well_ids: activeChart.datasets.map((item) => item.wellId),
                    x_curve_id: activeChart.xCurve,
                    y_curve_id: activeChart.yCurve,
                    filters: activeChart.filters,
                    apply_to: applyTo,
                    algorithm: kind,
                    hyperparameters: kind === 'random_forest' ? { n_estimators: 50, max_depth: 5 } : {},
                    cross_validate: true,
                    cv_folds: 5,
                    save_as_workflow_node: kind === 'random_forest',
                }
                : {
                    well_ids: activeChart.datasets.map((item) => item.wellId),
                    x_curve_id: activeChart.xCurve,
                    y_curve_id: activeChart.yCurve,
                    trendline_type: kind === 'polynomial2' ? 'polynomial' : kind === 'polynomial3' ? 'polynomial' : kind,
                    degree: kind === 'polynomial2' ? 2 : kind === 'polynomial3' ? 3 : undefined,
                    filters: activeChart.filters,
                    apply_to: applyTo,
                    confidence_interval: kind === 'gaussian_process' ? 0.95 : 0.0,
                };

            const endpoint = isML ? '/crossplot/trendline/ml' : '/crossplot/trendline/classical';
            const response = await fetchBackendJson<any>(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const trendline: CrossplotTrendline = {
                trendlineId: response.trendline_id,
                label: response.equation_str || kind,
                type: kind,
                degree: response.degree,
                applyTo: applyTo,
                visible: true,
                color: TRENDLINE_COLORS[kind] || '#FBBF24',
                r2: response.r2,
                rmse: response.rmse,
                cvR2Mean: response.cv_r2_mean ?? null,
                equationStr: response.equation_str,
                curvePoints: response.curve_points,
                ciUpper: response.ci_upper,
                ciLower: response.ci_lower,
                workflowInstanceId: response.workflow_instance_id ?? null,
            };
            addTrendline(activeChart.chartId, trendline);
        } finally {
            setTrendlineBusy(null);
        }
    };

    const handleAgentSubmit = async () => {
        if (!agentInput.trim() || !activeChart || activeChart.datasets.length === 0) {
            return;
        }
        const input = agentInput.toLowerCase();
        if (input.includes('clean sands')) {
            const response = await fetchBackendJson<{ matches: ResolveCurveMatch[] }>(
                '/crossplot/resolve-curve',
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ well_ids: activeChart.datasets.map((d) => d.wellId), term: 'GR' }),
                },
            );
            const match = response.matches[0];
            if (!match) {
                return;
            }
            const filter: CrossplotFilter = {
                filterId: crypto.randomUUID(),
                type: 'curve_expression',
                label: 'Clean sands',
                enabled: true,
                logic: 'AND',
                inverted: false,
                color: '#10B981',
                expressionCurveId: match.curve_id,
                conditions: [{ operator: '<', value: 50, logic: 'AND' }],
            };
            setAgentProposal({ type: 'filter', filter });
            return;
        }
        if (input.includes('fit a line')) {
            setAgentProposal({ type: 'trendline', trendline: 'linear' });
        }
        if (input.includes('remove all filters')) {
            setAgentProposal({ type: 'clear_filters' });
        }
    };

    const handleAcceptProposal = async () => {
        if (!agentProposal || !activeChart) {
            return;
        }
        if (agentProposal.type === 'filter') {
            addFilter(activeChart.chartId, agentProposal.filter);
        }
        if (agentProposal.type === 'trendline') {
            await handleAddTrendline(agentProposal.trendline);
        }
        if (agentProposal.type === 'clear_filters') {
            activeChart.filters.forEach((filter) => removeFilter(activeChart.chartId, filter.filterId));
        }
        setAgentProposal(null);
    };

    const totalPoints = activeData?.points.length || 0;
    const passingPoints = activeData?.points.filter((point) => point.passes_filters).length || 0;

    return (
        <div className="flex-1 h-full bg-[#0D1117] text-white font-inter">
            <div className="flex h-full">
                <div className="w-[200px] border-r border-[#1E2530] flex flex-col">
                    <div className="px-3 py-3 text-[11px] uppercase tracking-widest text-[#64748B]">Charts</div>
                    <div className="flex-1 overflow-y-auto">
                        {charts.map((chart) => (
                            <button
                                key={chart.chartId}
                                onClick={() => setActiveChart(chart.chartId)}
                                className={`w-full px-3 py-2 text-left text-[12px] ${chart.chartId === activeChart.chartId ? 'bg-[#1E2530] text-white' : 'text-[#94A3B8] hover:bg-[#161B22]'}`}
                            >
                                {chart.name}
                            </button>
                        ))}
                    </div>
                    <button
                        onClick={handleAddChart}
                        className="m-3 px-3 py-2 text-[12px] bg-[#1E2530] border border-[#2D3748] rounded-[6px] text-[#E5E7EB] flex items-center gap-2"
                    >
                        <Plus size={12} />
                        Add Crossplot
                    </button>
                </div>

                <div className="flex-1 flex flex-col">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[#1E2530]">
                        <div className="text-[14px] font-semibold">Analysis Workspace</div>
                        <button
                            onClick={handleAddChart}
                            className="px-3 py-2 bg-[#1D4ED8] text-white rounded-[6px] text-[11px] font-inter"
                        >
                            + New Crossplot
                        </button>
                    </div>

                    <div className="flex-1 overflow-hidden flex flex-col p-4 gap-4">
                        <div
                            className={`border ${dragOver ? 'border-[#3B82F6] bg-[#1D4ED8]/10' : 'border-[#2D3748] border-dashed'} rounded-[6px] p-4 transition-colors`}
                            onDragOver={(event) => {
                                event.preventDefault();
                                setDragOver(true);
                            }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={handleDrop}
                        >
                            {activeChart.datasets.length === 0 ? (
                                <div className="text-[12px] text-[#94A3B8]">Drop wells or datasets here, or drag from Project Browser</div>
                            ) : (
                                <div className="flex flex-col gap-2">
                                    {activeChart.datasets.map((dataset, index) => (
                                        <div key={`${dataset.wellId}-${index}`} className="flex items-center gap-3 text-[12px]">
                                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: dataset.color || WELL_PALETTE[index % WELL_PALETTE.length] }} />
                                            <div className="flex-1 text-[#E5E7EB]">{dataset.wellName} / {dataset.datasetName}</div>
                                            <button
                                                onClick={() => toggleDatasetVisibility(activeChart.chartId, dataset.wellId)}
                                                className="text-[#94A3B8] hover:text-white"
                                            >
                                                {dataset.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                                            </button>
                                            <button
                                                onClick={() => removeDataset(activeChart.chartId, dataset.wellId)}
                                                className="text-[#94A3B8] hover:text-white"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                            <div className="flex flex-col gap-2">
                                <div className="text-[11px] uppercase tracking-widest text-[#64748B]">X Axis</div>
                                <CurveSearchSelect
                                    wellIds={activeChart.datasets.map((item) => item.wellId)}
                                    valueLabel={activeData?.wells[0]?.x_curve?.curve_name}
                                    placeholder="type curve name or alias..."
                                    onSelect={resolveCurveSelect('x')}
                                />
                                <label className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                                    <input
                                        type="checkbox"
                                        checked={activeChart.xLog}
                                        onChange={(event) => updateChart(activeChart.chartId, { xLog: event.target.checked })}
                                    />
                                    log
                                </label>
                                <label className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                                    <input
                                        type="checkbox"
                                        checked={activeChart.xReversed}
                                        onChange={(event) => updateChart(activeChart.chartId, { xReversed: event.target.checked })}
                                    />
                                    reverse
                                </label>
                            </div>

                            <div className="flex flex-col gap-2">
                                <div className="text-[11px] uppercase tracking-widest text-[#64748B]">Y Axis</div>
                                <CurveSearchSelect
                                    wellIds={activeChart.datasets.map((item) => item.wellId)}
                                    valueLabel={activeData?.wells[0]?.y_curve?.curve_name}
                                    placeholder="type curve name or alias..."
                                    onSelect={resolveCurveSelect('y')}
                                />
                                <label className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                                    <input
                                        type="checkbox"
                                        checked={activeChart.yLog}
                                        onChange={(event) => updateChart(activeChart.chartId, { yLog: event.target.checked })}
                                    />
                                    log
                                </label>
                                <label className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                                    <input
                                        type="checkbox"
                                        checked={activeChart.yReversed}
                                        onChange={(event) => updateChart(activeChart.chartId, { yReversed: event.target.checked })}
                                    />
                                    reverse
                                </label>
                            </div>

                            <div className="flex flex-col gap-2">
                                <div className="text-[11px] uppercase tracking-widest text-[#64748B]">Color By</div>
                                <select
                                    value={activeChart.colorBy}
                                    onChange={(event) => updateChart(activeChart.chartId, { colorBy: event.target.value as any })}
                                    className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-3 py-2 text-[12px] text-[#E5E7EB]"
                                >
                                    <option value="depth">Depth</option>
                                    <option value="well">Well</option>
                                    <option value="curve">Curve</option>
                                    <option value="quality">Quality Flag</option>
                                </select>
                                {activeChart.colorBy === 'curve' && (
                                    <div className="space-y-2">
                                        <CurveSearchSelect
                                            wellIds={activeChart.datasets.map((item) => item.wellId)}
                                            valueLabel={activeData?.wells[0]?.color_curve?.curve_name || ''}
                                            placeholder="pick color curve"
                                            onSelect={handleColorCurveSelect}
                                        />
                                        <div className="flex items-center gap-2 text-[11px] text-[#94A3B8] font-jetbrains">
                                            <input
                                                type="number"
                                                className="w-full bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-2 py-1"
                                                placeholder="min"
                                                value={activeChart.colorMin ?? ''}
                                                onChange={(event) => {
                                                    const value = event.target.value;
                                                    updateChart(activeChart.chartId, { colorMin: value === '' ? null : Number(value) });
                                                }}
                                            />
                                            <span>to</span>
                                            <input
                                                type="number"
                                                className="w-full bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-2 py-1"
                                                placeholder="max"
                                                value={activeChart.colorMax ?? ''}
                                                onChange={(event) => {
                                                    const value = event.target.value;
                                                    updateChart(activeChart.chartId, { colorMax: value === '' ? null : Number(value) });
                                                }}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="border border-[#1E2530] rounded-[6px] overflow-hidden">
                            <div className="flex items-center gap-2 border-b border-[#1E2530]">
                                <button
                                    onClick={() => setActiveTab('filters')}
                                    className={`px-3 py-2 text-[12px] ${activeTab === 'filters' ? 'text-white' : 'text-[#64748B]'}`}
                                >
                                    Filters
                                </button>
                                <button
                                    onClick={() => setActiveTab('trendlines')}
                                    className={`px-3 py-2 text-[12px] ${activeTab === 'trendlines' ? 'text-white' : 'text-[#64748B]'}`}
                                >
                                    Trendlines
                                </button>
                                <button
                                    onClick={() => setActiveTab('stats')}
                                    className={`px-3 py-2 text-[12px] ${activeTab === 'stats' ? 'text-white' : 'text-[#64748B]'}`}
                                >
                                    Statistics
                                </button>
                            </div>

                            {activeTab === 'filters' && (
                                <div className="p-3 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="text-[11px] text-[#94A3B8]">Filter stack</div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => handleAddFilter('depth_range')}
                                                className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]"
                                            >
                                                + Depth
                                            </button>
                                            <button
                                                onClick={() => handleAddFilter('curve_expression')}
                                                className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]"
                                            >
                                                + Curve
                                            </button>
                                            <button
                                                onClick={() => handleAddFilter('formation')}
                                                className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]"
                                            >
                                                + Formation
                                            </button>
                                            <button
                                                onClick={() => handleAddFilter('cluster')}
                                                className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]"
                                            >
                                                + Cluster
                                            </button>
                                        </div>
                                    </div>

                                    {activeChart.filters.map((filter) => (
                                        <div key={filter.filterId} className="border border-[#1E2530] rounded-[6px] p-2 space-y-2">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => updateFilter(activeChart.chartId, filter.filterId, { enabled: !filter.enabled })}
                                                    className="text-[#94A3B8]"
                                                >
                                                    {filter.enabled ? 'ON' : 'OFF'}
                                                </button>
                                                <button
                                                    onClick={() => updateFilter(activeChart.chartId, filter.filterId, { logic: filter.logic === 'AND' ? 'OR' : 'AND' })}
                                                    className="px-2 py-1 text-[10px] bg-[#1E2530] rounded-[6px] text-[#94A3B8]"
                                                >
                                                    {filter.logic}
                                                </button>
                                                <div className="flex-1 text-[12px] text-[#E5E7EB]">{buildFilterLabel(filter)}</div>
                                                <input
                                                    type="color"
                                                    value={filter.color || '#ffffff'}
                                                    onChange={(event) => updateFilter(activeChart.chartId, filter.filterId, { color: event.target.value })}
                                                    className="w-6 h-6 bg-transparent border-0"
                                                />
                                                <button
                                                    onClick={() => updateFilter(activeChart.chartId, filter.filterId, { inverted: !filter.inverted })}
                                                    className={`px-2 py-1 text-[10px] rounded-[6px] ${filter.inverted ? 'bg-[#3B82F6]' : 'bg-[#1E2530]'}`}
                                                >
                                                    INV
                                                </button>
                                                <button
                                                    onClick={() => removeFilter(activeChart.chartId, filter.filterId)}
                                                    className="text-[#94A3B8]"
                                                >
                                                    <X size={12} />
                                                </button>
                                            </div>

                                            {filter.type === 'depth_range' && (
                                                <div className="flex gap-2">
                                                    <input
                                                        className="flex-1 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-2 py-1 text-[11px] font-jetbrains"
                                                        type="number"
                                                        value={filter.depthFrom ?? ''}
                                                        onChange={(event) => updateFilter(activeChart.chartId, filter.filterId, { depthFrom: Number(event.target.value) })}
                                                    />
                                                    <input
                                                        className="flex-1 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-2 py-1 text-[11px] font-jetbrains"
                                                        type="number"
                                                        value={filter.depthTo ?? ''}
                                                        onChange={(event) => updateFilter(activeChart.chartId, filter.filterId, { depthTo: Number(event.target.value) })}
                                                    />
                                                </div>
                                            )}

                                            {filter.type === 'curve_expression' && (
                                                <div className="space-y-2">
                                                    <CurveSearchSelect
                                                        wellIds={activeChart.datasets.map((item) => item.wellId)}
                                                        placeholder="Select curve"
                                                        onSelect={(match) => updateFilter(activeChart.chartId, filter.filterId, { expressionCurveId: match.curve_id, label: match.curve_name })}
                                                    />
                                                    {(filter.conditions || []).map((condition, index) => (
                                                        <div key={index} className="flex items-center gap-2">
                                                            <select
                                                                value={condition.operator}
                                                                onChange={(event) => {
                                                                    const next = [...(filter.conditions || [])];
                                                                    next[index] = { ...next[index], operator: event.target.value as CrossplotFilterCondition['operator'] };
                                                                    updateFilter(activeChart.chartId, filter.filterId, { conditions: next });
                                                                }}
                                                                className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-2 py-1 text-[11px]"
                                                            >
                                                                <option value=">">&gt;</option>
                                                                <option value="<">&lt;</option>
                                                                <option value=">=">&gt;=</option>
                                                                <option value="<=">&lt;=</option>
                                                                <option value="=">=</option>
                                                                <option value="!=">!=</option>
                                                            </select>
                                                            <input
                                                                type="number"
                                                                className="flex-1 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-2 py-1 text-[11px] font-jetbrains"
                                                                value={condition.value}
                                                                onChange={(event) => {
                                                                    const next = [...(filter.conditions || [])];
                                                                    next[index] = { ...next[index], value: Number(event.target.value) };
                                                                    updateFilter(activeChart.chartId, filter.filterId, { conditions: next });
                                                                }}
                                                            />
                                                            {index > 0 && (
                                                                <button
                                                                    className="text-[#94A3B8]"
                                                                    onClick={() => {
                                                                        const next = [...(filter.conditions || [])];
                                                                        next.splice(index, 1);
                                                                        updateFilter(activeChart.chartId, filter.filterId, { conditions: next });
                                                                    }}
                                                                >
                                                                    <X size={12} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    ))}
                                                    <div className="flex gap-2">
                                                        <button
                                                            onClick={() => updateFilter(activeChart.chartId, filter.filterId, {
                                                                conditions: [...(filter.conditions || []), { operator: '>', value: 0, logic: 'AND' }],
                                                            })}
                                                            className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]"
                                                        >
                                                            + AND
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {filter.type === 'formation' && (
                                                <div className="text-[11px] text-amber-300">
                                                    Formation tops not loaded for this project. Load a tops CSV to activate this filter.
                                                </div>
                                            )}
                                            {filter.type === 'cluster' && (
                                                <div className="text-[11px] text-[#94A3B8]">No cluster curves found. Run a clustering workflow to create one.</div>
                                            )}
                                        </div>
                                    ))}

                                    <div className="text-[11px] text-[#94A3B8]">
                                        Showing {passingPoints.toLocaleString()} of {totalPoints.toLocaleString()} points pass all filters
                                    </div>
                                </div>
                            )}

                            {activeTab === 'trendlines' && (
                                <div className="p-3 space-y-3">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <button onClick={() => handleAddTrendline('linear')} className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]">+ Linear</button>
                                        <button onClick={() => handleAddTrendline('polynomial2')} className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]">+ Quadratic</button>
                                        <button onClick={() => handleAddTrendline('random_forest')} className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]">+ Random Forest</button>
                                        <button onClick={() => handleAddTrendline('gaussian_process')} className="px-2 py-1 text-[11px] bg-[#1E2530] rounded-[6px]">+ Gaussian Process</button>
                                    </div>
                                    {trendlineBusy && (
                                        <div className="text-[11px] text-[#94A3B8]">Running trendline...</div>
                                    )}
                                    {activeChart.trendlines.map((trendline) => (
                                        <div key={trendline.trendlineId} className="border border-[#1E2530] rounded-[6px] p-2">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => updateTrendline(activeChart.chartId, trendline.trendlineId, { visible: !trendline.visible })}
                                                    className="text-[#94A3B8]"
                                                >
                                                    {trendline.visible ? 'ON' : 'OFF'}
                                                </button>
                                                <div className="flex-1 text-[12px] text-[#E5E7EB]">{trendline.label}</div>
                                                <div className="text-[11px] font-jetbrains text-[#94A3B8]">R2 {trendline.r2?.toFixed(3)}</div>
                                                <button onClick={() => removeTrendline(activeChart.chartId, trendline.trendlineId)} className="text-[#94A3B8]"><X size={12} /></button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {activeTab === 'stats' && (
                                <div className="p-3 text-[11px] text-[#94A3B8]">Statistics panel coming soon.</div>
                            )}
                        </div>

                        <div className="flex-1 border border-[#1E2530] rounded-[6px] overflow-hidden relative">
                            {crossplotLoading[activeChart.chartId] && (
                                <div className="absolute inset-0 bg-[#0D1117] opacity-60 animate-pulse" />
                            )}
                            <CrossplotCanvas
                                data={activeData}
                                config={activeChart}
                                onHover={(point, screen) => {
                                    setHoverPoint(point);
                                    setHoverPosition(screen);
                                }}
                                onHoverOut={() => {
                                    setHoverPoint(null);
                                    setHoverPosition(null);
                                }}
                                onSelectionChange={(count) => setSelectionCount(count)}
                            />
                            {hoverPoint && hoverPosition && (
                                <div
                                    className="absolute bg-[#111827] border border-[#1E2530] rounded-[6px] px-3 py-2 text-[11px] font-jetbrains"
                                    style={{ left: hoverPosition.x + 12, top: hoverPosition.y + 12 }}
                                >
                                    <div className="text-[#E5E7EB]">{activeData?.wells.find((w) => w.well_id === hoverPoint.well_id)?.well_name}</div>
                                    <div className="text-[#94A3B8]">Depth: {hoverPoint.depth.toFixed(1)}</div>
                                    <div className="text-[#94A3B8]">X: {hoverPoint.x.toFixed(3)}</div>
                                    <div className="text-[#94A3B8]">Y: {hoverPoint.y.toFixed(3)}</div>
                                    {hoverPoint.c !== null && <div className="text-[#94A3B8]">C: {hoverPoint.c.toFixed(2)}</div>}
                                </div>
                            )}
                            <div className="absolute bottom-3 right-3 bg-[#111827] border border-[#1E2530] rounded-[6px] px-3 py-2 text-[10px] font-jetbrains text-[#94A3B8]">
                                {activeChart.colorBy === 'well' && (
                                    <div className="space-y-1">
                                        {activeChart.datasets.map((dataset) => (
                                            <div key={dataset.wellId} className={`flex items-center gap-2 ${dataset.visible ? '' : 'line-through'}`}>
                                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: dataset.color }} />
                                                {dataset.wellName}
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="mt-2">{activeData?.total_points.toLocaleString() || 0} points</div>
                            </div>
                            {selectionCount > 0 && (
                                <div className="absolute bottom-3 left-3 bg-[#111827] border border-[#1E2530] rounded-[6px] px-3 py-2 text-[10px] font-jetbrains text-[#94A3B8]">
                                    {selectionCount.toLocaleString()} points selected
                                </div>
                            )}
                            {crossplotError[activeChart.chartId] && (
                                <div className="absolute top-3 right-3 bg-red-500/20 border border-red-500/40 text-red-300 text-[11px] px-3 py-2 rounded-[6px]">
                                    {crossplotError[activeChart.chartId]}
                                </div>
                            )}
                        </div>

                        <div className="mt-2">
                            <div className="border border-[#1E2530] rounded-[6px] px-3 py-2 flex items-center gap-2">
                                <div className="text-[#8B5CF6]">Agent</div>
                                <input
                                    className="flex-1 bg-transparent text-[12px] text-[#E5E7EB] font-inter outline-none"
                                    placeholder="Ask the agent..."
                                    value={agentInput}
                                    onChange={(event) => setAgentInput(event.target.value)}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter') {
                                            void handleAgentSubmit();
                                        }
                                    }}
                                />
                                <button onClick={() => handleAgentSubmit()} className="text-[11px] text-[#94A3B8]">Send</button>
                            </div>
                            {agentProposal && (
                                <div className="mt-2 border border-[#8B5CF6]/40 bg-[#1E1B4B]/30 rounded-[6px] p-3 text-[12px]">
                                    <div className="text-[#8B5CF6] font-medium mb-2">Agent Proposal</div>
                                    {agentProposal.type === 'filter' && (
                                        <div className="text-[#E5E7EB]">Add filter: {agentProposal.filter.label}</div>
                                    )}
                                    {agentProposal.type === 'trendline' && (
                                        <div className="text-[#E5E7EB]">Add {agentProposal.trendline} trendline</div>
                                    )}
                                    {agentProposal.type === 'clear_filters' && (
                                        <div className="text-[#E5E7EB]">Clear all filters</div>
                                    )}
                                    <div className="mt-3 flex gap-2">
                                        <button onClick={handleAcceptProposal} className="px-3 py-1 bg-[#8B5CF6] text-white rounded-[6px] text-[11px]">Accept</button>
                                        <button onClick={() => setAgentProposal(null)} className="px-3 py-1 bg-[#1E2530] text-[#94A3B8] rounded-[6px] text-[11px]">Reject</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AnalysisView;

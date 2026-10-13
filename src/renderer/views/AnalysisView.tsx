// src/renderer/views/AnalysisView.tsx
import React, { useEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import CrossplotArea from '../features/crossplot/components/CrossplotArea';
import { useCrossplotStore } from '../features/crossplot/crossplotStore';
import { CROSSPLOT_STORE_DEFAULTS } from '../features/crossplot/crossplotStore.defaults';
import type { CrossplotState } from '../features/crossplot/crossplotStore.types';
import type { CrossplotConfig } from '../features/crossplot/types';
import { usePlotInstance } from '../hooks/usePlotInstance';
import type { PlotComponentProps } from '../plots/types';
import { usePropertiesStore } from '../stores/propertiesStore';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { getActiveWorkspaceTab } from '../components/activeWorkspaceTab';

type PersistedCrossplotState = Pick<CrossplotState, 'charts' | 'activeChartId' | 'selectionTool' | 'selectionColor' | 'selectionAction'>;
type AnalysisViewProps = PlotComponentProps & { isVisible?: boolean };
const PICKETT_CHART_AXIS_DEFAULTS = {
  xLog: true,
  yLog: true,
  xReversed: false,
  yReversed: false,
  xMin: 0.2,
  xMax: 2000,
  yMin: 0.01,
  yMax: 1,
}

const AnalysisView: React.FC<AnalysisViewProps> = (props) => {
  const skipSyncRef = useRef(false);
  const activeDocumentId = useWorkspaceStore((state) => getActiveWorkspaceTab(state.workspaces.find((workspace) => workspace.id === state.activeWorkspaceId)?.layout)?.documentId ?? null);
  const isActiveDocument = activeDocumentId ? activeDocumentId === props.documentId : props.isVisible ?? true;
  const { instance, updateInstance } = usePlotInstance(props, 'crossplot');
  const { activeChartId, charts, selectionAction, selectionColor, selectionTool } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, selectionAction: s.selectionAction, selectionColor: s.selectionColor, selectionTool: s.selectionTool })));
  const setPropertiesContext = usePropertiesStore((s) => s.setContext);
  const persistedConfig = useMemo(() => ({ charts, activeChartId, selectionTool, selectionColor, selectionAction }), [activeChartId, charts, selectionAction, selectionColor, selectionTool]);
  const persistedConfigJson = JSON.stringify(persistedConfig);

  useEffect(() => {
    if (!isActiveDocument) return;
    assertCrossplotChartContext(setPropertiesContext);
  }, [isActiveDocument, activeChartId, setPropertiesContext]);

  useEffect(() => {
    if (!instance || !isActiveDocument) return;
    const saved = instance.config as Partial<PersistedCrossplotState> | undefined;
    if (hasRestorableCrossplotConfig(saved) || shouldInitializeBlankConfig(saved)) {
      const restoredConfig = toPersistedConfig(saved, useCrossplotStore.getState());
      if (JSON.stringify(currentPersistedConfig()) === JSON.stringify(restoredConfig)) return;
      skipSyncRef.current = true;
      useCrossplotStore.setState((state) => ({ ...state, ...restoredConfig }));
    }
  }, [instance, isActiveDocument]);

  useEffect(() => {
    if (!instance || !isActiveDocument) return;
    if (skipSyncRef.current) {
      skipSyncRef.current = false;
      return;
    }
    const activeChartTab = Math.max(charts.findIndex((chart) => chart.chartId === activeChartId), 0);
    if (instance.chartId === (activeChartId ?? undefined) && (instance.activeChartTab ?? 0) === activeChartTab && JSON.stringify(instance.config ?? {}) === persistedConfigJson) return;
    updateInstance({ chartId: activeChartId ?? undefined, activeChartTab, config: persistedConfig });
  }, [activeChartId, charts, instance, isActiveDocument, persistedConfig, persistedConfigJson, updateInstance]);

  return (
    <div
      className="flex flex-1 h-full w-full overflow-hidden"
      onFocusCapture={() => assertCrossplotChartContext(setPropertiesContext)}
      onPointerDownCapture={() => assertCrossplotChartContext(setPropertiesContext)}
    >
      <CrossplotArea layout="standalone" />
    </div>
  );
};

function assertCrossplotChartContext(setPropertiesContext: (context: { type: 'crossplot_chart'; chartId: string }) => void) {
  const state = useCrossplotStore.getState();
  const chartId = state.activeChartId ?? state.charts[0]?.chartId;
  if (chartId) setPropertiesContext({ type: 'crossplot_chart', chartId });
}

function currentPersistedConfig(): PersistedCrossplotState {
  return toPersistedConfig(useCrossplotStore.getState(), useCrossplotStore.getState());
}

function toPersistedConfig(config: Partial<PersistedCrossplotState> | unknown, fallback: PersistedCrossplotState): PersistedCrossplotState {
  const rawCharts = rawChartsFromConfig(config, fallback.charts);
  const charts = rawCharts.map(normalizeCrossplotChart);
  const persisted = isRecord(config) ? config as Partial<PersistedCrossplotState> : {};
  const persistedActiveChartId = typeof persisted.activeChartId === 'string' ? persisted.activeChartId : null;
  const persistedSelectionTool = persisted.selectionTool === 'pan' || persisted.selectionTool === 'box' || persisted.selectionTool === 'brush' || persisted.selectionTool === 'polygon' || persisted.selectionTool === 'lasso'
    ? persisted.selectionTool
    : undefined;
  const persistedSelectionAction = persisted.selectionAction === 'add' || persisted.selectionAction === 'remove' ? persisted.selectionAction : undefined;
  const activeChartId = persistedActiveChartId && charts.some((chart) => chart.chartId === persistedActiveChartId)
    ? persistedActiveChartId
    : charts[0]?.chartId ?? null;
  return {
    charts,
    activeChartId,
    selectionTool: persistedSelectionTool ?? fallback.selectionTool,
    selectionColor: typeof persisted.selectionColor === 'string' ? persisted.selectionColor : fallback.selectionColor,
    selectionAction: persistedSelectionAction ?? fallback.selectionAction,
  };
}

function rawChartsFromConfig(config: unknown, fallbackCharts: CrossplotConfig[]) {
  if (isRecord(config) && Array.isArray(config.charts)) return config.charts;
  if (isRecord(config) && isLegacyChartConfig(config)) return [config];
  if (isBlankConfig(config)) return [CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot')];
  return fallbackCharts;
}

function hasRestorableCrossplotConfig(config: unknown) {
  return isRecord(config) && ((Array.isArray(config.charts) && config.charts.length > 0) || isLegacyChartConfig(config));
}

function normalizeCrossplotChart(chart: unknown): CrossplotConfig {
  if (!isRecord(chart)) return CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot');
  const name = typeof chart.name === 'string' && chart.name ? chart.name : 'Crossplot';
  const normalized = {
    ...CROSSPLOT_STORE_DEFAULTS.createDefaultChart(name),
    ...chart,
    chartId: typeof chart.chartId === 'string' && chart.chartId ? chart.chartId : CROSSPLOT_STORE_DEFAULTS.createChartId(),
    name,
    datasets: Array.isArray(chart.datasets) ? chart.datasets : [],
    filters: Array.isArray(chart.filters) ? chart.filters : [],
    groups: Array.isArray(chart.groups) ? chart.groups : [],
    trendlines: Array.isArray(chart.trendlines) ? chart.trendlines : [],
    zoneNames: Array.isArray(chart.zoneNames) ? chart.zoneNames : [],
  } as CrossplotConfig;
  return normalizePickettChart(normalized);
}

function normalizePickettChart(chart: CrossplotConfig): CrossplotConfig {
  return chart.pickettOverlay ? { ...chart, ...PICKETT_CHART_AXIS_DEFAULTS } : chart;
}

function isLegacyChartConfig(value: Record<string, unknown>) {
  return 'chartId' in value || 'xCurve' in value || 'yCurve' in value || 'datasets' in value;
}

function isBlankConfig(value: unknown) {
  return isRecord(value) && Object.keys(value).length === 0;
}

function shouldInitializeBlankConfig(config: unknown) {
  if (!isBlankConfig(config)) return false;
  const { activeChartId, charts } = useCrossplotStore.getState();
  const activeChart = charts.find((chart) => chart.chartId === activeChartId) ?? charts[0];
  return Boolean(activeChart?.pickettOverlay);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export default AnalysisView;

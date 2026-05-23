// src/renderer/views/AnalysisView.tsx
import React, { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import CrossplotArea from '../features/crossplot/components/CrossplotArea';
import { useCrossplotStore } from '../features/crossplot/crossplotStore';
import type { CrossplotState } from '../features/crossplot/crossplotStore.types';
import { usePlotInstance } from '../hooks/usePlotInstance';
import type { PlotComponentProps } from '../plots/types';

type PersistedCrossplotState = Pick<CrossplotState, 'charts' | 'activeChartId' | 'selectionTool' | 'selectionColor' | 'selectionAction'>;

const AnalysisView: React.FC<PlotComponentProps> = (props) => {
  const bootstrappedRef = useRef(false);
  const skipSyncRef = useRef(false);
  const { instance, updateInstance } = usePlotInstance(props, 'crossplot');
  const { activeChartId, charts, selectionAction, selectionColor, selectionTool } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, selectionAction: s.selectionAction, selectionColor: s.selectionColor, selectionTool: s.selectionTool })));
  const persistedConfig = { charts, activeChartId, selectionTool, selectionColor, selectionAction };
  const persistedConfigJson = JSON.stringify(persistedConfig);

  useEffect(() => {
    if (!instance || bootstrappedRef.current) return;
    const saved = instance.config as Partial<PersistedCrossplotState> | undefined;
    if (Array.isArray(saved?.charts) && saved.charts.length > 0) {
      skipSyncRef.current = true;
      const restoredActiveChartId = saved.activeChartId && saved.charts.some((chart) => chart.chartId === saved.activeChartId) ? saved.activeChartId : saved.charts[0]?.chartId ?? null;
      useCrossplotStore.setState((state) => ({ ...state, charts: saved.charts!, activeChartId: restoredActiveChartId, selectionTool: saved.selectionTool ?? state.selectionTool, selectionColor: saved.selectionColor ?? state.selectionColor, selectionAction: saved.selectionAction ?? state.selectionAction, crossplotData: new Map(), crossplotLoading: {}, crossplotError: {}, distributionStats: new Map() }));
    }
    bootstrappedRef.current = true;
  }, [instance]);

  useEffect(() => {
    if (!instance || !bootstrappedRef.current) return;
    if (skipSyncRef.current) {
      skipSyncRef.current = false;
      return;
    }
    const activeChartTab = Math.max(charts.findIndex((chart) => chart.chartId === activeChartId), 0);
    if (instance.chartId === (activeChartId ?? undefined) && (instance.activeChartTab ?? 0) === activeChartTab && JSON.stringify(instance.config ?? {}) === persistedConfigJson) return;
    updateInstance({ chartId: activeChartId ?? undefined, activeChartTab, config: persistedConfig });
  }, [activeChartId, charts, instance, persistedConfig, persistedConfigJson, updateInstance]);

  return (
    <div className="flex flex-1 h-full w-full overflow-hidden">
      <CrossplotArea layout="standalone" />
    </div>
  );
};

export default AnalysisView;

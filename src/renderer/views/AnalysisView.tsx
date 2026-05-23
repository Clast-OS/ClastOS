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
    updateInstance({ chartId: activeChartId ?? undefined, activeChartTab: Math.max(charts.findIndex((chart) => chart.chartId === activeChartId), 0), config: { charts, activeChartId, selectionTool, selectionColor, selectionAction } });
  }, [activeChartId, charts, instance, selectionAction, selectionColor, selectionTool, updateInstance]);

  return (
    <div className="flex flex-1 h-full w-full overflow-hidden">
      <CrossplotArea layout="standalone" />
    </div>
  );
};

export default AnalysisView;

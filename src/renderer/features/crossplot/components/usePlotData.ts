import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCrossplotStore } from '../crossplotStore';
import { getPlotCanvasState } from './plotCanvasState';

export function usePlotData() {
  const { activeChartId, charts, crossplotData, fetchData } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, crossplotData: s.crossplotData, fetchData: s.fetchData })));
  const loading = useCrossplotStore((state) => state.crossplotLoading)[activeChartId || ''] || false;
  const chart = charts.find((item) => item.chartId === activeChartId);
  const data = activeChartId ? crossplotData.get(activeChartId) ?? null : null;
  const { noAxes, noWells, showEmpty, waitingForData } = getPlotCanvasState(chart, data, loading);
  const hasAxes = !!chart && !!chart.xCurve && !!chart.yCurve;
  useEffect(() => {
    if (!activeChartId || !chart || !hasAxes || chart.datasets.length === 0 || data || loading) return;
    void fetchData(activeChartId, { silent: true });
  }, [activeChartId, chart, data, fetchData, hasAxes, loading]);
  return {
    activeChartId, chart, data, loading, datasets: chart?.datasets || [],
    noAxes, noWells, showEmpty, waitingForData,
  };
}

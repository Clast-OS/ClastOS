import { useCrossplotStore } from '../crossplotStore';

export function usePlotData() {
  const { activeChartId, charts, crossplotData } = useCrossplotStore();
  const loading = useCrossplotStore((state) => state.crossplotLoading)[activeChartId || ''] || false;
  const chart = charts.find((item) => item.chartId === activeChartId);
  const data = activeChartId ? crossplotData.get(activeChartId) : null;
  const noWells = !chart || chart.datasets.length === 0;
  const noAxes = !!chart && chart.datasets.length > 0 && (!chart.xCurve || !chart.yCurve);
  const hasAxes = !!chart && !!chart.xCurve && !!chart.yCurve;
  return {
    activeChartId, chart, data, loading, datasets: chart?.datasets || [],
    showEmpty: noWells || noAxes || (!loading && hasAxes && (!data || !data.points?.length)),
    noAxes, noWells,
  };
}

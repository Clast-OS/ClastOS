import { useShallow } from 'zustand/react/shallow';
import { useCrossplotStore } from '../../crossplotStore';
import { PanelSection } from './PanelSection';
import { HistogramToggles } from './HistogramToggles';
import { PointAppearance } from './PointAppearance';

export function DisplayPanel() {
  const { activeChartId, charts, updateChart } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, updateChart: s.updateChart })));
  const chart = charts.find((item) => item.chartId === activeChartId);
  if (!chart || !activeChartId) return null;
  const setChart = (updates: Partial<typeof chart>) => updateChart(activeChartId, updates);
  return <PanelSection title="Display"><div className="space-y-3"><HistogramToggles showXHist={chart.showXHist} showYHist={chart.showYHist} toggle={(key, value) => setChart({ [key]: value })} /><PointAppearance chart={chart} setChart={setChart} /></div></PanelSection>;
}

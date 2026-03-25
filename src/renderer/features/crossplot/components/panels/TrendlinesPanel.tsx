import { useShallow } from 'zustand/react/shallow';
import { PanelSection } from './PanelSection';
import { TrendlineAdder } from './TrendlineAdder';
import { TrendlineGroupList } from './TrendlineGroupList';
import { TrendlineRow } from './TrendlineRow';
import { useTrendlineAdder } from './useTrendlineAdder';
import { useCrossplotStore } from '../../crossplotStore';

export function TrendlinesPanel() {
  const { activeChartId, charts, removeTrendline, updateTrendline } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, removeTrendline: s.removeTrendline, updateTrendline: s.updateTrendline })));
  const chart = charts.find((item) => item.chartId === activeChartId);
  if (!chart || !activeChartId) return null;
  const adder = useTrendlineAdder(activeChartId, chart);
  const activeCount = chart.trendlines.filter((trendline) => trendline.visible).length;
  return <PanelSection title="Trendlines" badge={activeCount > 0 ? `${activeCount} active` : undefined}><div className="space-y-1.5 flex flex-col">{chart.trendlines.map((trendline) => <TrendlineRow key={trendline.trendlineId} activeChartId={activeChartId} removeTrendline={removeTrendline} trendline={trendline} updateTrendline={updateTrendline} />)}{chart.trendlines.length === 0 && <div className="text-xs text-slate-500 italic px-1 py-1">No active trendlines.</div>}<TrendlineAdder {...adder} chart={chart} /><TrendlineGroupList activeChartId={activeChartId} chart={chart} /></div></PanelSection>;
}

import { useShallow } from 'zustand/react/shallow';
import { useCrossplotStore } from '../../crossplotStore';
import { PanelSection } from './PanelSection';
import { axisDefaults } from './axisDefaults';
import { AxisRow } from './AxisRow';
import { ColorAxisSection } from './ColorAxisSection';

export function AxesPanel() {
  const { activeChartId, charts, crossplotData, updateChart } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, crossplotData: s.crossplotData, updateChart: s.updateChart })));
  const chart = charts.find((item) => item.chartId === activeChartId), data = activeChartId ? crossplotData.get(activeChartId) : null;
  if (!chart || !activeChartId) return null;
  const resolveCurveSelect = (axis: 'x' | 'y') => (match: { curve_id: string; curve_name: string; quantity_type?: string | null }) => {
    const defaults = axisDefaults(axis, match.quantity_type), axisConfig = { curveId: match.curve_id, curveName: match.curve_name };
    updateChart(activeChartId, {
      ...(axis === 'x' ? { xCurve: axisConfig, xLog: defaults.log, xMax: defaults.max, xMin: defaults.min, xReversed: defaults.reversed } : {}),
      ...(axis === 'y' ? { yCurve: axisConfig, yLog: defaults.log, yMax: defaults.max, yMin: defaults.min, yReversed: defaults.reversed } : {}),
    });
    void useCrossplotStore.getState().fetchData(activeChartId);
  };
  const handleColorCurveSelect = (match: { curve_id: string; curve_name: string }) => { updateChart(activeChartId, { colorCurve: { curveId: match.curve_id, curveName: match.curve_name }, colorBy: 'curve' }); void useCrossplotStore.getState().fetchData(activeChartId); };
  const swapAxes = () => {
    updateChart(activeChartId, {
      xCurve: chart.yCurve,
      yCurve: chart.xCurve,
      xLog: chart.yLog,
      yLog: chart.xLog,
      xReversed: chart.yReversed,
      yReversed: chart.xReversed,
      xMin: chart.yMin,
      xMax: chart.yMax,
      yMin: chart.xMin,
      yMax: chart.xMax,
      userNodeEndpointLines: chart.userNodeEndpointLines?.map((line) => ({
        ...line,
        points: line.points.map((point) => ({
          ...point,
          x: point.y,
          y: point.x,
          xHandle: { ...point.yHandle, axis: 'x' as const, id: `x:${point.yHandle.paramId}` },
          yHandle: { ...point.xHandle, axis: 'y' as const, id: `y:${point.xHandle.paramId}` },
        })),
      })),
    });
    void useCrossplotStore.getState().fetchData(activeChartId);
  };
  return <PanelSection title="Axes Configuration"><div className="space-y-4"><button type="button" onClick={swapAxes} className="w-full rounded-[6px] border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800">Swap X/Y axes</button><AxisRow activeChartId={activeChartId} axis="x" chart={chart} onSelect={resolveCurveSelect('x')} range={data?.x_range} updateChart={updateChart} /><div className="h-px bg-slate-800/50" /><AxisRow activeChartId={activeChartId} axis="y" chart={chart} onSelect={resolveCurveSelect('y')} range={data?.y_range} updateChart={updateChart} /><div className="h-px bg-slate-800/50" /><ColorAxisSection activeChartId={activeChartId} chart={chart} onSelect={handleColorCurveSelect} valueLabel={data?.wells[0]?.color_curve?.curve_name || chart.colorCurve?.curveName || ''} updateChart={updateChart} /></div></PanelSection>;
}

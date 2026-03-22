/* 
 * Agent Analysis:
 * - Designer state: Used static mocked forms for X, Y, Z axes.
 * - Integration: Wires `appStore/analysisStore` and `CurveSearchSelect`.
 */

import { Lock, ChevronDown } from 'lucide-react';
import { PanelSection } from './PanelSection';
import { useCrossplotStore } from '../../crossplotStore';
import { CurveSearchSelect, type ResolveCurveMatch } from '../CurveSearchSelect';

const axisDefaults = (axis: 'x' | 'y', quantityType?: string | null) => {
    const lower = quantityType || '';
    const isResistivity = lower.includes('resistivity');
    const isSonic = lower.includes('dt') || lower.includes('sonic');
    const isDensity = lower === 'bulk_density';

    return {
        log: isResistivity,
        reversed: axis === 'x' ? isSonic : isDensity || isSonic,
    };
};

const fmt = (v: number | null | undefined) => v != null ? v.toFixed(2) : '–';

export function AxesPanel() {
  const { activeChartId, charts, crossplotData, updateChart } = useCrossplotStore();
  const chart = charts.find((c) => c.chartId === activeChartId);
  const data = activeChartId ? crossplotData.get(activeChartId) : null;
  if (!chart || !activeChartId) return null;

  const resolveCurveSelect = (axis: 'x' | 'y') => (match: ResolveCurveMatch) => {
      const defaults = axisDefaults(axis, match.quantity_type);
      const axisConfig = { curveId: match.curve_id, curveName: match.curve_name };
      updateChart(activeChartId, {
          ...(axis === 'x' ? { xCurve: axisConfig, xLog: defaults.log, xReversed: defaults.reversed } : {}),
          ...(axis === 'y' ? { yCurve: axisConfig, yLog: defaults.log, yReversed: defaults.reversed } : {}),
      });
      useCrossplotStore.getState().fetchData(activeChartId);
  };

  const handleColorCurveSelect = (match: ResolveCurveMatch) => {
      const axisConfig = { curveId: match.curve_id, curveName: match.curve_name };
      updateChart(activeChartId, { colorCurve: axisConfig, colorBy: 'curve' });
      useCrossplotStore.getState().fetchData(activeChartId);
  };

  return (
    <PanelSection title="Axes Configuration">
      <div className="space-y-4">
        
        {/* X Axis */}
        <div className="space-y-1.5 focus-within:ring-1 focus-within:ring-slate-700 p-1.5 -m-1.5 rounded-lg transition-all">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-300">X-Axis</label>
            <span className="text-[10px] text-slate-500 font-mono">{fmt(data?.x_range?.min)} – {fmt(data?.x_range?.max)}</span>
          </div>
          <CurveSearchSelect
              wellIds={chart.datasets.map((item) => item.wellId)}
              valueLabel={data?.wells[0]?.x_curve?.curve_name || chart.xCurve?.curveName || ''}
              placeholder="Search curve or alias..."
              onSelect={resolveCurveSelect('x')}
          />
          <div className="flex gap-2 text-[10px] text-slate-400">
            <label className="flex items-center gap-1 cursor-pointer hover:text-slate-300 transition-colors">
              <input type="checkbox" checked={chart.xLog} onChange={(e) => updateChart(activeChartId, { xLog: e.target.checked })} className="rounded bg-slate-800 border-slate-700 cursor-pointer" /> Log
            </label>
            <label className="flex items-center gap-1 cursor-pointer hover:text-slate-300 transition-colors">
              <input type="checkbox" checked={chart.xReversed} onChange={(e) => updateChart(activeChartId, { xReversed: e.target.checked })} className="rounded bg-slate-800 border-slate-700 cursor-pointer" /> Reverse
            </label>
          </div>
          <div className="flex gap-2 text-[10px] text-slate-400 items-center">
            <input type="number" step="any" value={chart.xMin ?? ''} onChange={e => updateChart(activeChartId, { xMin: e.target.value ? Number(e.target.value) : null })} placeholder={fmt(data?.x_range?.min)} className="w-16 bg-[#0D1117] border border-slate-700 rounded p-1 font-mono" />
            <span>to</span>
            <input type="number" step="any" value={chart.xMax ?? ''} onChange={e => updateChart(activeChartId, { xMax: e.target.value ? Number(e.target.value) : null })} placeholder={fmt(data?.x_range?.max)} className="w-16 bg-[#0D1117] border border-slate-700 rounded p-1 font-mono" />
          </div>
        </div>

        <div className="h-px bg-slate-800/50"></div>

        {/* Y Axis */}
        <div className="space-y-1.5 focus-within:ring-1 focus-within:ring-slate-700 p-1.5 -m-1.5 rounded-lg transition-all">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-300">Y-Axis</label>
            <span className="text-[10px] text-slate-500 font-mono">{fmt(data?.y_range?.min)} – {fmt(data?.y_range?.max)}</span>
          </div>
          <CurveSearchSelect
              wellIds={chart.datasets.map((item) => item.wellId)}
              valueLabel={data?.wells[0]?.y_curve?.curve_name || chart.yCurve?.curveName || ''}
              placeholder="Search curve or alias..."
              onSelect={resolveCurveSelect('y')}
          />
          <div className="flex gap-2 text-[10px] text-slate-400 items-center justify-between">
            <div className="flex gap-2">
              <label className="flex items-center gap-1 cursor-pointer hover:text-slate-300 transition-colors">
                <input type="checkbox" checked={chart.yLog} onChange={(e) => updateChart(activeChartId, { yLog: e.target.checked })} className="rounded bg-slate-800 border-slate-700 cursor-pointer" /> Log
              </label>
              <label className="flex items-center gap-1 cursor-pointer hover:text-slate-300 transition-colors">
                <input type="checkbox" checked={chart.yReversed} onChange={(e) => updateChart(activeChartId, { yReversed: e.target.checked })} className="rounded bg-slate-800 border-slate-700 cursor-pointer" /> Reverse
              </label>
            </div>
            {chart.hasY2 && (
               <button className="flex items-center gap-1 text-[10px] text-purple-400 hover:text-purple-300 cursor-pointer">
                 <Lock className="w-3 h-3" /> Sync Range
               </button>
            )}
          </div>
          <div className="flex gap-2 text-[10px] text-slate-400 items-center">
            <input type="number" step="any" value={chart.yMin ?? ''} onChange={e => updateChart(activeChartId, { yMin: e.target.value ? Number(e.target.value) : null })} placeholder={fmt(data?.y_range?.min)} className="w-16 bg-[#0D1117] border border-slate-700 rounded p-1 font-mono" />
            <span>to</span>
            <input type="number" step="any" value={chart.yMax ?? ''} onChange={e => updateChart(activeChartId, { yMax: e.target.value ? Number(e.target.value) : null })} placeholder={fmt(data?.y_range?.max)} className="w-16 bg-[#0D1117] border border-slate-700 rounded p-1 font-mono" />
          </div>
        </div>

        {/* Z Axis (Color) */}
        <div className="h-px bg-slate-800/50"></div>
        <div className="space-y-1.5 focus-within:ring-1 focus-within:ring-slate-700 p-1.5 -m-1.5 rounded-lg transition-all">
          <label className="text-xs font-semibold text-slate-300 flex justify-between">
            Color By
            <span className="text-[10px] text-slate-500 font-mono">Z</span>
          </label>
          <div className="relative">
             <select 
               className="w-full bg-[#13161E] border border-slate-700 rounded p-1.5 text-xs text-slate-300 outline-none focus:border-slate-500 cursor-pointer appearance-none pr-8"
               value={chart.colorBy}
               onChange={(e) => updateChart(activeChartId, { colorBy: e.target.value as any })}
             >
                <option value="depth">Depth</option>
                <option value="curve">Curve Value</option>
                <option value="well">Well</option>
                <option value="quality">Quality Flag</option>
             </select>
             <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
          </div>
          
          {chart.colorBy === 'curve' && (
              <div className="space-y-1.5 mt-2">
                 <CurveSearchSelect
                     wellIds={chart.datasets.map((item) => item.wellId)}
                     valueLabel={data?.wells[0]?.color_curve?.curve_name || chart.colorCurve?.curveName || ''}
                     placeholder="Search color curve..."
                     onSelect={handleColorCurveSelect}
                 />
                 <div className="flex gap-2 text-[10px] text-slate-400 items-center">
                    <input type="number" value={chart.colorMin ?? ''} onChange={e => updateChart(activeChartId, { colorMin: e.target.value ? Number(e.target.value) : null })} placeholder="min" className="w-16 bg-[#0D1117] border border-slate-700 rounded p-1" />
                    <span>to</span>
                    <input type="number" value={chart.colorMax ?? ''} onChange={e => updateChart(activeChartId, { colorMax: e.target.value ? Number(e.target.value) : null })} placeholder="max" className="w-16 bg-[#0D1117] border border-slate-700 rounded p-1" />
                 </div>
              </div>
          )}
        </div>
      </div>
    </PanelSection>
  );
}

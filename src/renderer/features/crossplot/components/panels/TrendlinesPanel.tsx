/* 
 * Agent Analysis:
 * - Designer state: Used hardcoded components for Linear and Polynomial trendlines.
 * - Integration: Mapped `trendlines` array from `analysisStore` and added real ML logic.
 */

import { Plus, Edit2, ChevronDown, X } from 'lucide-react';
import { PanelSection } from './PanelSection';
import { useCrossplotStore } from '../../crossplotStore';
import { useState } from 'react';
import { fetchBackendJson } from '../../../../lib/backendClient';
import type { CrossplotTrendline } from '../../types';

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

export function TrendlinesPanel() {
  const { activeChartId, charts, addTrendline, removeTrendline, updateTrendline } = useCrossplotStore();
  const [showOptions, setShowOptions] = useState(false);
  const [trendlineBusy, setTrendlineBusy] = useState<string | null>(null);

  const chart = charts.find((c) => c.chartId === activeChartId);
  if (!chart || !activeChartId) return null;

  const activeCount = chart.trendlines.filter(t => t.visible).length;

  const handleAddTrendline = async (kind: string) => {
      if (!chart.xCurve || !chart.yCurve) return;
      setTrendlineBusy(kind);
      setShowOptions(false);
      try {
          const applyTo = chart.filters.length ? 'filtered' : 'all';
          const isML = ['random_forest', 'gaussian_process', 'gradient_boosting'].includes(kind);
          const payload = isML
              ? {
                  well_ids: chart.datasets.map((item) => item.wellId),
                  x_curve_id: chart.xCurve.curveId,
                  y_curve_id: chart.yCurve.curveId,
                  filters: chart.filters,
                  apply_to: applyTo,
                  algorithm: kind,
                  hyperparameters: kind === 'random_forest' ? { n_estimators: 50, max_depth: 5 } : {},
                  cross_validate: true,
                  cv_folds: 5,
                  save_as_workflow_node: kind === 'random_forest',
              }
              : {
                  well_ids: chart.datasets.map((item) => item.wellId),
                  x_curve_id: chart.xCurve.curveId,
                  y_curve_id: chart.yCurve.curveId,
                  trendline_type: kind === 'polynomial2' ? 'polynomial' : kind === 'polynomial3' ? 'polynomial' : kind,
                  degree: kind === 'polynomial2' ? 2 : kind === 'polynomial3' ? 3 : undefined,
                  filters: chart.filters,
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
          addTrendline(activeChartId, trendline);
      } catch (err) {
          console.error(err);
      } finally {
          setTrendlineBusy(null);
      }
  };

  return (
    <PanelSection title="Trendlines" badge={activeCount > 0 ? `${activeCount} active` : undefined}>
      <div className="space-y-1.5 flex flex-col">
        {chart.trendlines.map(trendline => (
          <div key={trendline.trendlineId} className="flex items-center gap-2 text-xs group py-1">
            <input type="checkbox" checked={trendline.visible} onChange={(e) => updateTrendline(activeChartId, trendline.trendlineId, { visible: e.target.checked })} className="rounded bg-slate-800 border-slate-700 cursor-pointer" />
            <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: trendline.color }}></div>
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex justify-between items-center pr-2">
                <span className="text-slate-300 font-medium truncate">{trendline.label}</span>
                {trendline.r2 !== undefined && <span className="text-white font-mono font-bold shrink-0">R²={(trendline.r2 || 0).toFixed(3)}</span>}
              </div>
              {trendline.equationStr && (
                <div className="flex justify-between items-center mt-0.5 pr-2">
                  <span className="text-[10px] text-slate-500 font-mono truncate">{trendline.equationStr}</span>
                  {trendline.rmse !== undefined && <span className="text-[9px] text-slate-600 font-mono shrink-0">RMSE={(trendline.rmse || 0).toFixed(3)}</span>}
                </div>
              )}
            </div>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
            <button onClick={() => removeTrendline(activeChartId, trendline.trendlineId)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
        ))}

        {chart.trendlines.length === 0 && (
          <div className="text-xs text-slate-500 italic px-1 py-1">No active trendlines.</div>
        )}

        <div className="relative mt-2">
          <button 
             onClick={() => setShowOptions(!showOptions)}
             className="w-full py-1.5 border border-dashed border-slate-700 hover:border-slate-500 rounded text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3 h-3" /> Add Trendline {trendlineBusy && '(Processing...)'}
          </button>
          {showOptions && (
             <div className="absolute top-10 right-0 w-48 bg-[#1A1D27] border border-slate-700 shadow-xl rounded z-50 p-1 flex flex-col">
                 <div className="px-2 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Classical</div>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('linear')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Linear</button>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('logarithmic')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Logarithmic</button>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('power_law')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Power Law</button>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('exponential')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Exponential</button>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('polynomial2')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Polynomial (d=2)</button>
                 
                 <div className="border-t border-slate-700 my-1"></div>
                 <div className="px-2 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Machine Learning</div>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('random_forest')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Random Forest</button>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('gaussian_process')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Gaussian Process</button>
                 <button disabled={trendlineBusy !== null} onClick={() => handleAddTrendline('gradient_boosting')} className="text-left px-2 py-1 text-xs text-slate-300 hover:bg-[#252A36] rounded cursor-pointer">Gradient Boosting</button>
             </div>
          )}
        </div>
        
        <div className="flex items-center gap-2 mt-2">
          <span className="text-[10px] text-slate-500">Applied to:</span>
          <button className="flex items-center gap-1 text-[10px] bg-[#0F1117] border border-slate-700 px-1.5 py-0.5 rounded text-slate-300 cursor-pointer">
            All points <ChevronDown className="w-3 h-3 opacity-50" />
          </button>
        </div>
      </div>
    </PanelSection>
  );
}

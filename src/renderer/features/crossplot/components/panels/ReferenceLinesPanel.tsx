import { useShallow } from 'zustand/react/shallow';
import { PanelSection } from './PanelSection';
import { useCrossplotStore } from '../../crossplotStore';
import { getAll } from '../../templates';

export function ReferenceLinesPanel() {
  const { activeChartId, charts, updateChart } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, updateChart: s.updateChart })));
  const chart = charts.find((c) => c.chartId === activeChartId);
  if (!chart || !activeChartId) return null;
  if (chart.pickettOverlay) return null;
  const previewLines = Array.from(new Map(getAll().flatMap((template) => template.referenceLines).map((line) => [line.name, line])).values());

  return (
    <PanelSection title="Reference Lines" defaultOpen={true}>
      <div className="space-y-2">
        <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
          <input 
            type="checkbox" 
            checked={chart.showMineralLines} 
            onChange={(e) => updateChart(activeChartId, { showMineralLines: e.target.checked })}
            className="mt-0.5 appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" 
          />
          <div className="flex flex-col gap-1">
            <span>Mineral lines (auto)</span>
            <div className="flex items-center gap-3 text-[10px] text-slate-400">
              {previewLines.map((line) => <span key={line.name} className="flex items-center gap-1"><div className="w-3 h-1 rounded-sm" style={{ backgroundColor: line.color }}></div> {line.name}</span>)}
            </div>
          </div>
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer grayscale opacity-50">
          <input type="checkbox" disabled className="appearance-none w-3 h-3 border border-slate-600 rounded-sm cursor-not-allowed" /> Fluid lines (Phase 2)
        </label>
      </div>
    </PanelSection>
  );
}

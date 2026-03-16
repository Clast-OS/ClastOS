/* 
 * Agent Analysis:
 * - Designer state: Handled BottomBar visibility for right panel.
 * - Integration: Right panel open state kept local to parent `CrossplotArea`, since it only toggles view.
 * - Point counts and axes labels extracted dynamically from `analysisStore`.
 */

import { Settings, Maximize2, ChevronDown } from 'lucide-react';
import { useCrossplotStore } from '../crossplotStore';
import ThemeSwitcher from './ThemeSwitcher';

export default function BottomBar({ setRightPanelOpen, rightPanelOpen }: any) {
  const { activeChartId, charts, crossplotData } = useCrossplotStore();
  const chart = charts.find((c) => c.chartId === activeChartId);
  const data = activeChartId ? crossplotData.get(activeChartId) : null;
  const totalPoints = data?.total_points || 0;

  return (
    <div className="h-10 bg-[#1A1D27] border-t border-slate-800 flex items-center px-3 gap-3 shrink-0">
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 font-medium">X:</span>
        <button className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 rounded text-slate-300 transition-colors cursor-pointer">
          {chart?.xCurve?.curveName || 'Select'} <ChevronDown className="w-3 h-3 opacity-50" />
        </button>
      </div>
      
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 font-medium">Y:</span>
        <button className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 rounded text-slate-300 transition-colors cursor-pointer">
          {chart?.yCurve?.curveName || 'Select'} <ChevronDown className="w-3 h-3 opacity-50" />
        </button>
      </div>

      <div className="h-4 w-px bg-slate-700 mx-1"></div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 font-medium">Color:</span>
        <button className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 rounded text-slate-300 transition-colors cursor-pointer">
          {chart?.colorBy === 'well' ? 'Well' : chart?.colorBy === 'depth' ? 'Depth' : 'Well'} <ChevronDown className="w-3 h-3 opacity-50" />
        </button>
      </div>

      <div className="ml-auto flex items-center gap-4">
        {activeChartId && (
          <span className="text-xs font-mono text-slate-400">{totalPoints.toLocaleString()} pts</span>
        )}
        
        <div className="flex items-center gap-1">
          <ThemeSwitcher />
          <button 
            className={`p-1.5 rounded transition-colors cursor-pointer ${rightPanelOpen ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            onClick={() => setRightPanelOpen(!rightPanelOpen)}
            title="Toggle Settings Panel"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer">
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* 
 * Agent Analysis:
 * - Designer state: Handled BottomBar visibility for right panel.
 * - Integration: Right panel open state kept local to parent `CrossplotArea`, since it only toggles view.
 * - Point counts and axes labels extracted dynamically from `analysisStore`.
 */

import { Maximize2, ChevronDown, PanelLeft, PanelRight, Filter, Eye, ArrowLeft, ArrowRight, ArrowUp, ArrowDown } from 'lucide-react';
import { useCrossplotStore } from '../crossplotStore';
import ThemeSwitcher from './ThemeSwitcher';
import { CurveDropdown } from './CurveDropdown';

export default function BottomBar({ 
  setLeftPanelOpen, 
  leftPanelOpen, 
  setRightPanelOpen, 
  rightPanelOpen 
}: any) {
  const { activeChartId, charts, crossplotData, distributionStats, updateChart } = useCrossplotStore();
  const chart = charts.find((c) => c.chartId === activeChartId);
  const data = activeChartId ? crossplotData.get(activeChartId) : null;
  const stats = activeChartId ? distributionStats.get(activeChartId) : null;
  const totalPoints = data?.total_points || 0;

  const handleAxisSelect = (axis: 'x' | 'y') => (curveName: string) => {
      if (!activeChartId) return;
      const axisConfig = { curveId: curveName, curveName: curveName };
      updateChart(activeChartId, {
          [axis === 'x' ? 'xCurve' : 'yCurve']: axisConfig
      });
  };

  const wellIds = chart?.datasets.map(d => d.wellId) || [];

  return (
    <div className="h-10 bg-[#1A1D27] border-t border-slate-800 flex items-center px-3 gap-3 shrink-0">
      <div className="flex items-center gap-1">
        <CurveDropdown 
          label="X" 
          wellIds={wellIds} 
          value={chart?.xCurve?.curveName || ''} 
          onSelect={handleAxisSelect('x')} 
        />
      </div>
      
      <div className="flex items-center gap-1">
        <CurveDropdown 
          label="Y" 
          wellIds={wellIds} 
          value={chart?.yCurve?.curveName || ''} 
          onSelect={handleAxisSelect('y')} 
        />
      </div>

      <div className="h-4 w-px bg-slate-700 mx-1"></div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 font-medium">Color:</span>
        <div className="relative group">
          <select 
            className="appearance-none bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 pr-6 rounded text-xs text-slate-300 transition-colors cursor-pointer outline-none h-7"
            value={chart?.colorBy || 'well'}
            onChange={(e) => activeChartId && updateChart(activeChartId, { colorBy: e.target.value as any })}
          >
            <option value="well">Well</option>
            <option value="depth">Depth</option>
            <option value="curve">Curve</option>
            <option value="quality">Quality</option>
          </select>
          <ChevronDown className="w-3 h-3 opacity-50 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      <div className="ml-auto flex items-center gap-4">
        {activeChartId && (
          <div className="flex items-center gap-3">
            {/* Main Stats */}
            <div className="flex items-center gap-2 px-2 py-0.5 bg-[#0F1117] border border-slate-700 rounded text-[10px] font-mono">
              <div className="flex items-center gap-1 text-emerald-400" title="Visible Points">
                <Eye className="w-3 h-3" />
                <span>{(stats?.visible ?? totalPoints).toLocaleString()}</span>
              </div>
              <div className="w-px h-2.5 bg-slate-800"></div>
              <div className="flex items-center gap-1 text-slate-400" title="Filtered Points">
                <Filter className="w-3 h-3" />
                <span>{(stats?.filtered ?? 0).toLocaleString()}</span>
              </div>
              <div className="w-px h-2.5 bg-slate-800"></div>
              <div className="text-slate-500" title="Total Points">
                Total: {totalPoints.toLocaleString()}
              </div>
            </div>

            {/* Directional Hints */}
            {stats && (stats.outLeft > 0 || stats.outRight > 0 || stats.outTop > 0 || stats.outBottom > 0) && (
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 bg-purple-900/20 border border-purple-500/30 rounded text-[9px] font-bold text-purple-400 animate-pulse">
                {stats.outLeft > 0 && <div className="flex items-center gap-0.5" title={`${stats.outLeft} points to the left`}><ArrowLeft className="w-2.5 h-2.5" />{stats.outLeft}</div>}
                {stats.outRight > 0 && <div className="flex items-center gap-0.5" title={`${stats.outRight} points to the right`}><ArrowRight className="w-2.5 h-2.5" />{stats.outRight}</div>}
                {stats.outTop > 0 && <div className="flex items-center gap-0.5" title={`${stats.outTop} points above`}><ArrowUp className="w-2.5 h-2.5" />{stats.outTop}</div>}
                {stats.outBottom > 0 && <div className="flex items-center gap-0.5" title={`${stats.outBottom} points below`}><ArrowDown className="w-2.5 h-2.5" />{stats.outBottom}</div>}
              </div>
            )}
          </div>
        )}
        
        <div className="flex items-center gap-1">
          <ThemeSwitcher />
          
          <button 
            className={`p-1.5 rounded transition-colors cursor-pointer ${leftPanelOpen ? 'bg-purple-900/30 text-purple-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            onClick={() => setLeftPanelOpen(!leftPanelOpen)}
            title="Toggle Left Sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <button 
            className={`p-1.5 rounded transition-colors cursor-pointer ${rightPanelOpen ? 'bg-purple-900/30 text-purple-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            onClick={() => setRightPanelOpen(!rightPanelOpen)}
            title="Toggle Right Sidebar"
          >
            <PanelRight className="w-4 h-4" />
          </button>

          <button className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer">
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

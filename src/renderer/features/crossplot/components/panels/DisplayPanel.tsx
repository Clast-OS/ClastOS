/* 
 * Agent Analysis:
 * - Designer state: Used `showXHist`, `pointShape`, `filteredOpacity`, `pointBorder`, `borderColor`.
 * - Integration: Reads from `chart` in `analysisStore` and dispatches `updateChart`. 
 */

import { PanelSection } from './PanelSection';
import { useCrossplotStore } from '../../crossplotStore';
import type { CrossplotConfig } from '../../types';

export function DisplayPanel() {
  const { activeChartId, charts, updateChart } = useCrossplotStore();
  const chart = charts.find((c) => c.chartId === activeChartId);
  if (!chart || !activeChartId) return null;

  return (
    <PanelSection title="Display">
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">X Histogram (Top)</span>
          <label className="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" className="sr-only peer" checked={chart.showXHist} onChange={(e) => updateChart(activeChartId, { showXHist: e.target.checked })} />
            <div className="w-7 h-4 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-purple-500"></div>
          </label>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Y Histogram (Right)</span>
          <label className="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" className="sr-only peer" checked={chart.showYHist} onChange={(e) => updateChart(activeChartId, { showYHist: e.target.checked })} />
            <div className="w-7 h-4 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-purple-500"></div>
          </label>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Point size</span>
          <div className="flex items-center gap-2">
            <input type="range" min="1" max="10" value={chart.pointSize} onChange={(e) => updateChart(activeChartId, { pointSize: parseInt(e.target.value) })} className="w-24 accent-purple-500 cursor-pointer" />
            <span className="font-mono text-slate-500 w-6 text-right">{chart.pointSize}px</span>
          </div>
        </div>
        
        <div className="h-px bg-slate-800 my-2"></div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Point shape</span>
          <select value={chart.pointShape} onChange={(e) => updateChart(activeChartId, { pointShape: e.target.value })} className="bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none w-24">
            <option>Circle</option>
            <option>Diamond</option>
            <option>Square</option>
            <option>Triangle</option>
            <option>Cross</option>
            <option>X mark</option>
          </select>
        </div>

        <div className="flex flex-col gap-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Filtered opacity</span>
            <div className="flex items-center gap-2">
              <input type="range" min="0" max="50" value={chart.filteredOpacity} onChange={(e) => updateChart(activeChartId, { filteredOpacity: parseInt(e.target.value) })} className="w-24 accent-purple-500 cursor-pointer" />
              <span className="font-mono text-slate-500 w-8 text-right">{chart.filteredOpacity}%</span>
            </div>
          </div>
          <span className="text-[10px] text-slate-500 italic">Hidden (0%) or dimmed (&gt;0%)</span>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Border width</span>
          <div className="flex items-center gap-2">
            <input 
              type="range" 
              min="0" 
              max="5" 
              step="1"
              value={chart.pointBorderWidth} 
              onChange={(e) => updateChart(activeChartId, { pointBorderWidth: parseInt(e.target.value) })} 
              className="w-24 accent-purple-500 cursor-pointer" 
            />
            <span className="font-mono text-slate-500 w-8 text-right">{chart.pointBorderWidth}px</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Border color</span>
          <div className="flex items-center gap-2">
            <input 
              type="color" 
              value={chart.pointBorderColor} 
              onChange={(e) => updateChart(activeChartId, { pointBorderColor: e.target.value })}
              className="w-6 h-6 p-0 border-0 bg-transparent cursor-pointer"
            />
            <span className="font-mono text-[10px] text-slate-500 uppercase">{chart.pointBorderColor}</span>
          </div>
        </div>

        <div className="h-px bg-slate-800 my-2"></div>

        <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 px-1">Grid Settings</div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Grid color</span>
          <div className="flex items-center gap-2">
            <input 
              type="color" 
              value={chart.gridColor} 
              onChange={(e) => updateChart(activeChartId, { gridColor: e.target.value })}
              className="w-6 h-6 p-0 border-0 bg-transparent cursor-pointer"
            />
            <span className="font-mono text-[10px] text-slate-500 uppercase">{chart.gridColor}</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Grid thickness</span>
          <div className="flex items-center gap-2">
            <input 
              type="range" 
              min="1" 
              max="5" 
              step="1"
              value={chart.gridWidth} 
              onChange={(e) => updateChart(activeChartId, { gridWidth: parseInt(e.target.value) })} 
              className="w-24 accent-purple-500 cursor-pointer" 
            />
            <span className="font-mono text-slate-500 w-8 text-right">{chart.gridWidth}px</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Grid type</span>
          <select 
            value={chart.gridType} 
            onChange={(e) => updateChart(activeChartId, { gridType: e.target.value as CrossplotConfig['gridType'] })} 
            className="bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none w-24"
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
            <option value="none">None</option>
          </select>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Grid lines</span>
          <div className="flex items-center gap-2">
            <input 
              type="range" 
              min="2" 
              max="20" 
              step="1"
              value={chart.gridLines ?? 10} 
              onChange={(e) => updateChart(activeChartId, { gridLines: parseInt(e.target.value) })} 
              className="w-24 accent-purple-500 cursor-pointer" 
            />
            <span className="font-mono text-slate-500 w-8 text-right">{chart.gridLines ?? 10}</span>
          </div>
        </div>
      </div>
    </PanelSection>
  );
}

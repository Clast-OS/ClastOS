import { Bookmark, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';

import type { CrossplotFilter } from '../../types';
import { useCrossplotStore } from '../../crossplotStore';
import { getAll } from '../../filters';
import { selectedCrossplotIds } from '../../selectedCrossplotIds';
import { PanelSection } from './PanelSection';
import { createFilter } from './createFilter';
import { FilterRow } from './FilterRow';

export function FiltersPanel() {
  const { activeChartId, charts, addFilter, crossplotData, removeFilter, updateFilter } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, addFilter: s.addFilter, crossplotData: s.crossplotData, removeFilter: s.removeFilter, updateFilter: s.updateFilter })));
  const chart = charts.find((item) => item.chartId === activeChartId), activeData = activeChartId ? crossplotData.get(activeChartId) || null : null;
  if (!chart || !activeChartId) return null;
  const activeCount = chart.filters.filter((filter) => filter.enabled).length, ids = selectedCrossplotIds(chart.datasets);
  return <PanelSection title="Filters" badge={activeCount > 0 ? `${activeCount} active` : undefined}><div className="space-y-1.5"><div className="flex justify-end mb-1 relative group/presets"><button className="text-[10px] text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer transition-colors"><Bookmark className="w-3 h-3" /> Presets</button><div className="absolute top-full right-0 mt-1 w-48 bg-surface border border-slate-700 rounded-md shadow-xl opacity-0 group-hover/presets:opacity-100 pointer-events-none group-hover/presets:pointer-events-auto z-50 transition-opacity"><div className="px-3 py-2 border-b border-slate-700 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Saved Filters</div><button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Clean Sand (GR &lt; 50)</button><button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Pay Zone (Por &gt; 15%)</button><div className="border-t border-slate-700" /><button className="w-full text-left px-3 py-2 text-xs text-purple-400 hover:bg-slate-800 hover:text-purple-300 transition-colors flex items-center gap-1 cursor-pointer"><Plus className="w-3 h-3" /> Save Current</button></div></div>{chart.filters.map((filter) => <FilterRow key={filter.filterId} activeChartId={activeChartId} datasetIds={ids.datasetIds} filter={filter} removeFilter={removeFilter} updateFilter={updateFilter} wellIds={ids.wellIds} />)}{chart.filters.length === 0 && <div className="text-xs text-slate-500 italic px-1 py-1">No active filters.</div>}<div className="flex flex-wrap gap-1.5 mt-3">{getAll().filter((item) => item.menu).map((item) => <button key={item.id} onClick={() => addFilter(activeChartId, createFilter(item.id as CrossplotFilter['type'], activeData))} className="px-2 py-1 bg-surface border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">{item.label}</button>)}</div><div className="text-[10px] text-slate-500 mt-2 font-mono">Showing points...</div></div></PanelSection>;
}

/* 
 * Agent Analysis:
 * - Designer state: Hardcoded count, "saved filters" popup.
 * - Integration: Reads `filters` array from `analysisStore`. Connects to `removeFilter` action.
 * - Action mapping: Added real filter iteration.
 */

import { Bookmark, Plus, Edit2, X } from 'lucide-react';
import { PanelSection } from './PanelSection';
import { useAnalysisStore } from '../../../../stores/analysisStore';
import type { CrossplotFilter } from '../../../../types/crossplot';

const buildFilterLabel = (filter: CrossplotFilter): string => {
    if (filter.type === 'depth_range' && filter.depthFrom !== undefined && filter.depthTo !== undefined) {
        return `Depth ${filter.depthFrom} - ${filter.depthTo}`;
    }
    if (filter.type === 'formation') {
        return `Formation: ${(filter.formationNames || []).join(', ') || 'Select formation'}`;
    }
    if (filter.type === 'cluster') {
        return `Cluster ${filter.clusterIds?.join(', ') || ''}`.trim();
    }
    if (filter.type === 'well') {
        return `Well filter (${filter.wellIds?.length || 0})`;
    }
    if (filter.type === 'curve_expression') {
        const conditions = filter.conditions || [];
        const formatted = conditions
            .map((cond) => `${cond.operator} ${cond.value}${cond.value2 ? ` and ${cond.value2}` : ''}`)
            .join(' ');
        return `${filter.label || 'Curve expression'} ${formatted}`.trim();
    }
    return filter.label || 'Filter';
};

export function FiltersPanel() {
  const { activeChartId, charts, addFilter, removeFilter, updateFilter, crossplotData } = useAnalysisStore();
  const chart = charts.find((c) => c.chartId === activeChartId);
  const activeData = activeChartId ? crossplotData.get(activeChartId) : null;
  if (!chart || !activeChartId) return null;

  const activeCount = chart.filters.filter(f => f.enabled).length;

  const handleAddFilter = (type: CrossplotFilter['type']) => {
      const base: CrossplotFilter = {
          filterId: crypto.randomUUID(),
          type,
          label: '',
          enabled: true,
          logic: 'AND',
          inverted: false,
          color: null,
      };

      if (type === 'depth_range') {
          base.depthFrom = activeData?.points[0]?.depth ?? 0;
          base.depthTo = activeData?.points[activeData?.points.length - 1]?.depth ?? 0;
      }
      if (type === 'curve_expression') {
          base.conditions = [{ operator: '<', value: 50, logic: 'AND' }];
      }
      if (type === 'formation') {
          base.formationNames = [];
      }
      if (type === 'cluster') {
          base.clusterIds = [];
      }
      if (type === 'well') {
          base.wellIds = chart.datasets.map((item) => item.wellId);
      }
      base.label = buildFilterLabel(base);
      addFilter(activeChartId, base);
  };

  return (
    <PanelSection title="Filters" badge={activeCount > 0 ? `${activeCount} active` : undefined}>
      <div className="space-y-1.5">
        <div className="flex justify-end mb-1 relative group/presets">
          <button className="text-[10px] text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer transition-colors">
            <Bookmark className="w-3 h-3" /> Presets
          </button>
          <div className="absolute top-full right-0 mt-1 w-48 bg-[#1A1D27] border border-slate-700 rounded-md shadow-xl opacity-0 group-hover/presets:opacity-100 pointer-events-none group-hover/presets:pointer-events-auto z-50 transition-opacity">
            <div className="px-3 py-2 border-b border-slate-700 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Saved Filters</div>
            <button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Clean Sand (GR &lt; 50)</button>
            <button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Pay Zone (Por &gt; 15%)</button>
            <div className="border-t border-slate-700"></div>
            <button className="w-full text-left px-3 py-2 text-xs text-purple-400 hover:bg-slate-800 hover:text-purple-300 transition-colors flex items-center gap-1 cursor-pointer"><Plus className="w-3 h-3" /> Save Current</button>
          </div>
        </div>
        
        {chart.filters.map(filter => (
          <div key={filter.filterId} className={`flex items-center gap-2 text-xs group ${filter.enabled ? '' : 'opacity-50'}`}>
            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: filter.color || '#10B981', border: filter.enabled ? 'none' : '1px solid #64748b' }}></div>
            <button onClick={() => updateFilter(activeChartId, filter.filterId, { logic: filter.logic === 'AND' ? 'OR' : 'AND' })} className="px-2 py-1 text-[10px] bg-[#1E2530] rounded-[6px] text-[#94A3B8] cursor-pointer hover:bg-slate-700">{filter.logic}</button>
            <span className={`flex-1 text-slate-300 truncate ${filter.enabled ? '' : 'line-through text-slate-500'}`}>
              {buildFilterLabel(filter)}
            </span>
            <button onClick={() => updateFilter(activeChartId, filter.filterId, { enabled: !filter.enabled })} className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer" title="Toggle"><Edit2 className="w-3 h-3" /></button>
            <button onClick={() => removeFilter(activeChartId, filter.filterId)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer" title="Remove"><X className="w-3 h-3" /></button>
          </div>
        ))}

        {chart.filters.length === 0 && (
          <div className="text-xs text-slate-500 italic px-1 py-1">No active filters.</div>
        )}

        <div className="flex flex-wrap gap-1.5 mt-3">
          <button onClick={() => handleAddFilter('depth_range')} className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Depth</button>
          <button onClick={() => handleAddFilter('curve_expression')} className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Curve</button>
          <button onClick={() => handleAddFilter('formation')} className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Formation</button>
          <button onClick={() => handleAddFilter('cluster')} className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Cluster</button>
        </div>
        <div className="text-[10px] text-slate-500 mt-2 font-mono">
          Showing points...
        </div>
      </div>
    </PanelSection>
  );
}

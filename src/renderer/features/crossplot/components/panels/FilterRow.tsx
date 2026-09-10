import { ChevronDown, X } from 'lucide-react';

import type { CrossplotFilter } from '../../types';

import { FilterEditor } from './FilterEditor';
import { buildFilterLabel } from './filterLabel';

export function FilterRow(props: { activeChartId: string; datasetIds: string[]; filter: CrossplotFilter; removeFilter: (chartId: string, filterId: string) => void; updateFilter: (chartId: string, filterId: string, updates: Partial<CrossplotFilter>) => void; wellIds: string[]; }) {
  const { activeChartId, datasetIds, filter, removeFilter, updateFilter, wellIds } = props;
  return <div className="space-y-2 mb-3 last:mb-0"><div className={`flex items-center gap-2 text-xs group ${filter.enabled ? '' : 'opacity-50'}`}><div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: filter.color || 'var(--color-success)', border: filter.enabled ? 'none' : '1px solid #64748b' }} /><button onClick={() => updateFilter(activeChartId, filter.filterId, { logic: filter.logic === 'AND' ? 'OR' : 'AND' })} className="px-2 py-0.5 text-[10px] bg-elevated rounded-sm text-text-secondary cursor-pointer hover:bg-slate-700 font-bold">{filter.logic}</button><span className={`flex-1 text-slate-300 truncate font-medium ${filter.enabled ? '' : 'line-through text-slate-500'}`}>{buildFilterLabel(filter)}</span><button onClick={() => updateFilter(activeChartId, filter.filterId, { enabled: !filter.enabled })} className={`p-1 hover:text-white cursor-pointer transition-colors ${filter.enabled ? 'text-slate-400' : 'text-purple-400 opacity-100'}`} title={filter.enabled ? 'Disable' : 'Enable'}><ChevronDown className={`w-3 h-3 transition-transform ${filter.enabled ? '' : '-rotate-90'}`} /></button><button onClick={() => removeFilter(activeChartId, filter.filterId)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer transition-colors" title="Remove"><X className="w-3 h-3" /></button></div><FilterEditor activeChartId={activeChartId} datasetIds={datasetIds} filter={filter} updateFilter={updateFilter} wellIds={wellIds} /></div>;
}

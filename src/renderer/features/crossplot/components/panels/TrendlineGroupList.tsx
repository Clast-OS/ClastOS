import { X } from 'lucide-react';

import type { CrossplotConfig } from '../../types';
import { useCrossplotStore } from '../../crossplotStore';

export function TrendlineGroupList({ activeChartId, chart }: { activeChartId: string; chart: CrossplotConfig }) {
  if (chart.groups.length === 0) return null;
  return <div className="mt-4 space-y-1.5"><div className="px-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Manual Groups</div>{chart.groups.map((group) => <div key={group.groupId} className="flex items-center gap-2 text-xs group py-1"><div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: group.color }} /><span className="text-slate-300 flex-1 truncate">{group.name} ({group.depths.length} pts)</span><button onClick={() => useCrossplotStore.getState().removeGroup(activeChartId, group.groupId)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button></div>)}</div>;
}

import { Activity, Filter, Eye, Sigma } from 'lucide-react';

import { useHistogramStore } from '../histogramStore';

function statLabel(label: string, value: number | null) {
  return `${label}: ${value == null ? '–' : value.toFixed(2)}`;
}

export function HistogramBottomBar(props: { documentId: string }) {
  const document = useHistogramStore((state) => state.documents[props.documentId]);
  const stats = document?.data?.stats;
  return <div className="flex h-12 shrink-0 items-center gap-3 border-t border-slate-800/80 bg-[#11161f]/95 px-4 backdrop-blur-sm">
    <div className="flex items-center gap-2 rounded-[6px] border border-emerald-500/20 bg-emerald-500/8 px-2.5 py-1 font-mono text-[10px] text-emerald-300">
      <Eye className="h-3 w-3" />
      <span>{stats?.visible_points ?? 0}</span>
    </div>
    <div className="flex items-center gap-2 rounded-[6px] border border-slate-700 bg-slate-950/60 px-2.5 py-1 font-mono text-[10px] text-slate-300">
      <Filter className="h-3 w-3 text-slate-400" />
      <span>{stats?.filtered_points ?? 0}</span>
      <span className="text-slate-500">filtered</span>
    </div>
    <div className="flex items-center gap-2 rounded-[6px] border border-slate-700 bg-slate-950/60 px-2.5 py-1 font-mono text-[10px] text-slate-300">
      <Activity className="h-3 w-3 text-cyan-300" />
      <span>{stats?.total_points ?? 0}</span>
      <span className="text-slate-500">total</span>
    </div>
    <div className="ml-auto flex min-w-0 items-center gap-2 overflow-hidden">
      <div className="flex items-center gap-1 rounded-[6px] border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[10px] text-slate-400">
        <Sigma className="h-3 w-3 text-slate-500" />
        <span>{statLabel('Mean', stats?.mean ?? null)}</span>
      </div>
      <div className="rounded-[6px] border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[10px] text-slate-400">{statLabel('P10', stats?.p10 ?? null)}</div>
      <div className="rounded-[6px] border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[10px] text-slate-200">{statLabel('P50', stats?.p50 ?? null)}</div>
      <div className="rounded-[6px] border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[10px] text-slate-400">{statLabel('P90', stats?.p90 ?? null)}</div>
    </div>
  </div>;
}

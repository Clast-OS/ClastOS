import type { OracleUniverse } from '../contracts/scopeV1'

interface Props {
  stats: OracleUniverse['stats'] | null;
}

export function StatsBar({ stats }: Props) {
  if (!stats) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1 px-1 text-[9px] text-slate-500 font-medium">
      <div className="flex items-center gap-1">
        <span className="text-slate-300">{stats.matching_wells}</span>
        <span>/</span>
        <span>{stats.total_wells} wells match</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-slate-300">{stats.matching_dataset_groups}</span>
        <span>/</span>
        <span>{stats.total_dataset_groups} dataset names match</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-slate-300">{stats.matching_curve_groups}</span>
        <span>/</span>
        <span>{stats.total_curve_groups} curve names match</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-slate-300">{stats.zones_with_overlap}</span>
        <span>/</span>
        <span>{stats.total_zones} zones overlap</span>
      </div>
    </div>
  );
}

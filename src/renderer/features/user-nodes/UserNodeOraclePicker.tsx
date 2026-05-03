import { EntityPanel } from '../../workflow/components/EntityPanel'
import { IntervalSelector } from '../../workflow/components/IntervalSelector'
import { StatsBar } from '../../workflow/components/StatsBar'
import type { useUserNodeOracle } from './useUserNodeOracle'

interface Props {
  oracle: ReturnType<typeof useUserNodeOracle>
}

export function UserNodeOraclePicker({ oracle }: Props) {
  const setList = (key: 'well_ids' | 'dataset_name_filter' | 'curve_name_filter', values: string[]) => {
    oracle.setSelection({ ...oracle.selection, [key]: values })
  }
  const toggle = (key: 'well_ids' | 'dataset_name_filter' | 'curve_name_filter', id: string) => {
    const values = oracle.selection[key]
    setList(key, values.includes(id) ? values.filter((item) => item !== id) : [...values, id])
  }
  const matchingCurveNames = oracle.visibleCurveGroups.filter((row) => row.satisfies).map((row) => row.id)
  const matchingDatasetNames = oracle.visibleDatasetGroups.filter((row) => row.satisfies).map((row) => row.id)
  const matchingWellIds = oracle.visibleWells.filter((row) => row.satisfies).map((row) => row.id)
  return (
    <div className="space-y-3 rounded-[6px] border border-[#30363D] bg-[#0D1117] p-3">
      <p className="bg-[#111827] px-2 py-1 font-jetbrains text-xs font-bold uppercase tracking-[0.18em] text-[#94A3B8]">
        Scope Oracle
      </p>
      <StatsBar stats={oracle.universe?.stats ?? null} />
      <EntityPanel
        label="Curves"
        rows={oracle.visibleCurveGroups}
        selected={oracle.selection.curve_name_filter}
        onToggle={(id) => toggle('curve_name_filter', id)}
        onSelectAll={(ids) => setList('curve_name_filter', ids)}
        onClearAll={() => setList('curve_name_filter', [])}
        matchingIds={matchingCurveNames}
      />
      <EntityPanel
        label="Datasets"
        rows={oracle.visibleDatasetGroups}
        selected={oracle.selection.dataset_name_filter}
        onToggle={(id) => toggle('dataset_name_filter', id)}
        onSelectAll={(ids) => setList('dataset_name_filter', ids)}
        onClearAll={() => setList('dataset_name_filter', [])}
        matchingIds={matchingDatasetNames}
      />
      <EntityPanel
        label="Wells"
        rows={oracle.visibleWells}
        selected={oracle.selection.well_ids}
        onToggle={(id) => toggle('well_ids', id)}
        onSelectAll={(ids) => setList('well_ids', ids)}
        onClearAll={() => setList('well_ids', [])}
        matchingIds={matchingWellIds}
      />
      <IntervalSelector
        selection={oracle.selection.interval}
        zones={oracle.universe?.zones ?? []}
        onUpdate={(patch) => oracle.setSelection({
          ...oracle.selection,
          interval: { ...oracle.selection.interval, ...patch },
        })}
        wellNames={oracle.wellNames}
        selectedWellIds={oracle.selection.well_ids}
      />
      <div className="rounded-[6px] border border-[#30363D] bg-[#111827] p-2 text-xs text-[#CBD5E1]">
        {oracle.readiness.status === 'blocked' ? 'Blocked' : 'Ready'} · {oracle.scope?.summary ?? 'No selected scope'}
      </div>
    </div>
  )
}

import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { ScopeCurvesSection } from './ScopeCurvesSection'
import { ScopeDatasetSection } from './ScopeDatasetSection'
import { ScopeLivePreview } from './ScopeLivePreview'
import { ScopeSummaryStats } from './ScopeSummaryStats'
import { ScopeWellsSection } from './ScopeWellsSection'
import { ScopeZoneModeSection } from './ScopeZoneModeSection'
import type { ScopeQuery } from './scopeQueryTypes'
import { SCOPE_CARD_CLS } from './scopeQueryTypes'
import { useScopeOptions } from './useScopeOptions'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

export function ScopeQueryEditor({ workflowId, nodeId, config }: Props) {
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig)
  const wells = useProjectStore((state) => state.wells)
  const query = (config.query as ScopeQuery | undefined) ?? {}
  const patch = (next: ScopeQuery) => updateNodeConfig(workflowId, nodeId, { ...config, query: { ...query, ...next, wells: { ...(query.wells ?? {}), ...(next.wells ?? {}) }, datasets: { ...(query.datasets ?? {}), ...(next.datasets ?? {}) }, curves: { ...(query.curves ?? {}), ...(next.curves ?? {}) }, zones: { ...(query.zones ?? {}), ...(next.zones ?? {}) } } })
  const options = useScopeOptions(wells, query)

  return <div className="space-y-4">
    <div className={SCOPE_CARD_CLS}><p className="text-xs uppercase tracking-widest text-slate-500">Scope Query</p></div>
    <ScopeSummaryStats totalWells={wells.length} matchedWellCount={options.matchedWellCount} matchedDatasetCount={options.matchedDatasetCount} zoneCount={options.zoneCount} zoneMode={query.zone_mode ?? 'full_dataset'} />
    <ScopeCurvesSection measurementOptions={options.measurementOptions} mnemonicOptions={options.mnemonicOptions} query={query} patch={patch} />
    <ScopeWellsSection options={options.wellNames} query={query} patch={patch} />
    <ScopeDatasetSection options={options.datasetNames} query={query} patch={patch} />
    <ScopeZoneModeSection datasetOptions={options.zoneDatasetNames} query={query} patch={patch} zoneOptions={options.zoneNames} />
    <ScopeLivePreview wellCount={options.matchedWellCount} datasetCount={options.matchedDatasetCount} zoneCount={options.zoneCount} zoneMode={query.zone_mode ?? 'full_dataset'} />
  </div>
}

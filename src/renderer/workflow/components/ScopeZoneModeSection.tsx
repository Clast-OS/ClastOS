import { ScopeInlineMultiSelect } from './ScopeInlineMultiSelect'
import { ScopeSearchPicker } from './ScopeSearchPicker'
import { SCOPE_CARD_CLS, SCOPE_INPUT_CLS, SCOPE_LABEL_CLS, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { datasetOptions: string[]; query: ScopeQuery; patch: ScopeQueryPatch; zoneOptions: string[]; zoneNamesByDataset: Record<string, string[]> }

export function ScopeZoneModeSection({ datasetOptions, query, patch, zoneOptions, zoneNamesByDataset }: Props) {
  const hasDataset = !!query.zone_dataset_name && datasetOptions.includes(query.zone_dataset_name)
  return <div className={SCOPE_CARD_CLS}>
    <p className={SCOPE_LABEL_CLS}>Interval</p>
    <div className="grid grid-cols-2 gap-2">
      <select className={SCOPE_INPUT_CLS} value={query.zone_mode ?? 'full_dataset'} onChange={(e) => patch({ zone_mode: e.target.value as ScopeQuery['zone_mode'] })}>
        <option value="full_dataset">Full dataset</option>
        <option value="zones">Zones</option>
      </select>
      <ScopeSearchPicker emptyLabel="Select zone dataset" options={datasetOptions} value={query.zone_dataset_name ?? ''} onChange={(value) => patch({ zone_dataset_name: value, zone_names: zoneNamesByDataset[value] ?? [], zones: { names: zoneNamesByDataset[value] ?? [] } })} />
    </div>
    <ScopeInlineMultiSelect disabled={!hasDataset} emptyLabel={hasDataset ? 'All zones' : 'Pick zone dataset first'} options={zoneOptions} selected={query.zone_names ?? query.zones?.names ?? []} onSetSelected={(items) => patch({ zone_names: items, zones: { names: items } })} />
  </div>
}

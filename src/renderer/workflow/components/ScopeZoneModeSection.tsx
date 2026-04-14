import { SCOPE_CARD_CLS, SCOPE_INPUT_CLS, SCOPE_LABEL_CLS, joinScopeList, splitScopeList, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { datasetOptions: string[]; query: ScopeQuery; patch: ScopeQueryPatch; zoneOptions: string[] }

export function ScopeZoneModeSection({ datasetOptions, query, patch, zoneOptions }: Props) {
  return <div className={SCOPE_CARD_CLS}>
    <p className={SCOPE_LABEL_CLS}>Interval</p>
    <div className="grid grid-cols-2 gap-2">
      <select className={SCOPE_INPUT_CLS} value={query.zone_mode ?? 'full_dataset'} onChange={(e) => patch({ zone_mode: e.target.value as ScopeQuery['zone_mode'] })}>
        <option value="full_dataset">Full dataset</option>
        <option value="zones">Zones</option>
      </select>
      <input className={SCOPE_INPUT_CLS} placeholder="Zone dataset" value={query.zone_dataset_name ?? ''} onChange={(e) => patch({ zone_dataset_name: e.target.value })} />
    </div>
    <div className="flex flex-wrap gap-2">
      {datasetOptions.slice(0, 6).map((name) => <button key={name} type="button" className={`rounded-[6px] px-2 py-1 text-xs ${query.zone_dataset_name === name ? 'bg-[#2563EB] text-white' : 'border border-[#1E2530] text-slate-300'}`} onClick={() => patch({ zone_dataset_name: name })}>{name}</button>)}
    </div>
    <input className={SCOPE_INPUT_CLS} placeholder="zone_1, zone_2, zone_3" value={joinScopeList(query.zone_names ?? query.zones?.names)} onChange={(e) => patch({ zone_names: splitScopeList(e.target.value), zones: { names: splitScopeList(e.target.value) } })} />
    <div className="flex flex-wrap gap-2">
      {zoneOptions.slice(0, 8).map((name) => <button key={name} type="button" className={`rounded-[6px] px-2 py-1 text-xs ${query.zone_names?.includes(name) ? 'bg-[#2563EB] text-white' : 'border border-[#1E2530] text-slate-300'}`} onClick={() => patch({ zone_names: query.zone_names?.includes(name) ? (query.zone_names ?? []).filter((item) => item !== name) : [...(query.zone_names ?? []), name], zones: { names: query.zone_names?.includes(name) ? (query.zone_names ?? []).filter((item) => item !== name) : [...(query.zone_names ?? []), name] } })}>{name}</button>)}
    </div>
  </div>
}

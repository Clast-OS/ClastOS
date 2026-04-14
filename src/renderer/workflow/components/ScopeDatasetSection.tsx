import { SCOPE_CARD_CLS, SCOPE_INPUT_CLS, SCOPE_LABEL_CLS, joinScopeList, splitScopeList, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { options: string[]; query: ScopeQuery; patch: ScopeQueryPatch }

export function ScopeDatasetSection({ options, query, patch }: Props) {
  return <div className={SCOPE_CARD_CLS}>
    <div className="flex items-center justify-between">
      <p className={SCOPE_LABEL_CLS}>Datasets</p>
      <button type="button" className="text-xs text-slate-400" onClick={() => patch({ datasets: { name_in: [] } })}>Any valid</button>
    </div>
    <input className={SCOPE_INPUT_CLS} placeholder="Raw LAS, FINAL" value={joinScopeList(query.datasets?.name_in)} onChange={(e) => patch({ datasets: { name_in: splitScopeList(e.target.value) } })} />
    <div className="flex flex-wrap gap-2">
      {options.slice(0, 8).map((name) => <button key={name} type="button" className={`rounded-[6px] px-2 py-1 text-xs ${query.datasets?.name_in?.includes(name) ? 'bg-[#2563EB] text-white' : 'border border-[#1E2530] text-slate-300'}`} onClick={() => patch({ datasets: { name_in: query.datasets?.name_in?.includes(name) ? (query.datasets?.name_in ?? []).filter((item) => item !== name) : [...(query.datasets?.name_in ?? []), name] } })}>{name}</button>)}
    </div>
  </div>
}

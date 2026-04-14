import { SCOPE_CARD_CLS, SCOPE_INPUT_CLS, SCOPE_LABEL_CLS, joinScopeList, splitScopeList, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { options: string[]; query: ScopeQuery; patch: ScopeQueryPatch }

export function ScopeWellsSection({ options, query, patch }: Props) {
  return <div className={SCOPE_CARD_CLS}>
    <div className="flex items-center justify-between">
      <p className={SCOPE_LABEL_CLS}>Wells</p>
      <button type="button" className="text-xs text-slate-400" onClick={() => patch({ wells: { name_in: [] } })}>All wells</button>
    </div>
    <input className={SCOPE_INPUT_CLS} placeholder="15/9-19, L05-06, L05-07" value={joinScopeList(query.wells?.name_in)} onChange={(e) => patch({ wells: { name_in: splitScopeList(e.target.value) } })} />
    <div className="flex flex-wrap gap-2">
      {options.slice(0, 8).map((name) => <button key={name} type="button" className={`rounded-[6px] px-2 py-1 text-xs ${query.wells?.name_in?.includes(name) ? 'bg-[#2563EB] text-white' : 'border border-[#1E2530] text-slate-300'}`} onClick={() => patch({ wells: { name_in: query.wells?.name_in?.includes(name) ? (query.wells?.name_in ?? []).filter((item) => item !== name) : [...(query.wells?.name_in ?? []), name] } })}>{name}</button>)}
    </div>
  </div>
}

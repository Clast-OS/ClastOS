import { ScopeInlineMultiSelect } from './ScopeInlineMultiSelect'
import { SCOPE_CARD_CLS, SCOPE_LABEL_CLS, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { options: string[]; query: ScopeQuery; patch: ScopeQueryPatch }

export function ScopeWellsSection({ options, query, patch }: Props) {
  return <div className={SCOPE_CARD_CLS}>
    <div className="flex items-center justify-between">
      <p className={SCOPE_LABEL_CLS}>Wells</p>
      <button type="button" className="text-xs text-slate-400" onClick={() => patch({ wells: { name_in: [] } })}>All wells</button>
    </div>
    <ScopeInlineMultiSelect emptyLabel="All wells" options={options} selected={query.wells?.name_in ?? []} onSetSelected={(items) => patch({ wells: { name_in: items } })} />
  </div>
}

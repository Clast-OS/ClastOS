import { ScopeInlineMultiSelect } from './ScopeInlineMultiSelect'
import { SCOPE_CARD_CLS, SCOPE_LABEL_CLS, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { options: string[]; query: ScopeQuery; patch: ScopeQueryPatch }

export function ScopeDatasetSection({ options, query, patch }: Props) {
  return <div className={SCOPE_CARD_CLS}>
    <div className="flex items-center justify-between">
      <p className={SCOPE_LABEL_CLS}>Datasets</p>
      <button type="button" className="text-xs text-slate-400" onClick={() => patch({ datasets: { name_in: [] } })}>Any valid</button>
    </div>
    <ScopeInlineMultiSelect emptyLabel="Any valid dataset" options={options} selected={query.datasets?.name_in ?? []} onSetSelected={(items) => patch({ datasets: { name_in: items } })} />
  </div>
}

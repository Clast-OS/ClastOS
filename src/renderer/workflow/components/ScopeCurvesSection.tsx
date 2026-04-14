import { SCOPE_CARD_CLS, SCOPE_INPUT_CLS, SCOPE_LABEL_CLS, joinScopeList, splitScopeList, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { query: ScopeQuery; patch: ScopeQueryPatch }

export function ScopeCurvesSection({ query, patch }: Props) {
  return <div className={SCOPE_CARD_CLS}>
    <p className={SCOPE_LABEL_CLS}>Input</p>
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1">
        <span className="text-xs text-slate-400">Curve mnemonics</span>
        <input className={SCOPE_INPUT_CLS} placeholder="GR, SGR, CGR" value={joinScopeList(query.curves?.mnemonics)} onChange={(e) => patch({ curves: { mnemonics: splitScopeList(e.target.value) } })} />
      </label>
      <label className="space-y-1">
        <span className="text-xs text-slate-400">Measurements</span>
        <input className={SCOPE_INPUT_CLS} placeholder="gamma_ray" value={joinScopeList(query.curves?.measurement_in ?? query.curves?.quantity_type_in)} onChange={(e) => patch({ curves: { measurement_in: splitScopeList(e.target.value) } })} />
      </label>
    </div>
  </div>
}

import { ScopeInlineMultiSelect } from './ScopeInlineMultiSelect'
import { SCOPE_CARD_CLS, SCOPE_LABEL_CLS, type ScopeQuery, type ScopeQueryPatch } from './scopeQueryTypes'

interface Props { measurementOptions: string[]; mnemonicOptions: string[]; query: ScopeQuery; patch: ScopeQueryPatch }

export function ScopeCurvesSection({ measurementOptions, mnemonicOptions, query, patch }: Props) {
  return <div className={SCOPE_CARD_CLS}>
    <p className={SCOPE_LABEL_CLS}>Input</p>
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1">
        <span className="text-xs text-slate-400">Curve mnemonics</span>
        <ScopeInlineMultiSelect emptyLabel="Select mnemonics" options={mnemonicOptions} selected={query.curves?.mnemonics ?? []} onSetSelected={(items) => patch({ curves: { mnemonics: items } })} />
      </label>
      <label className="space-y-1">
        <span className="text-xs text-slate-400">Measurements</span>
        <ScopeInlineMultiSelect emptyLabel="Select measurements" options={measurementOptions} selected={query.curves?.measurement_in ?? query.curves?.quantity_type_in ?? []} onSetSelected={(items) => patch({ curves: { measurement_in: items } })} />
      </label>
    </div>
  </div>
}

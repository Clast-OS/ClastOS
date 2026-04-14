import { SCOPE_CARD_CLS, SCOPE_LABEL_CLS } from './scopeQueryTypes'

interface Props {
  datasetCount: number
  wellCount: number
  zoneCount: number
  zoneMode: string
}

export function ScopeLivePreview(props: Props) {
  const ready = props.wellCount > 0 && props.datasetCount > 0 && (props.zoneMode !== 'zones' || props.zoneCount > 0)
  return <div className={SCOPE_CARD_CLS}>
    <p className={SCOPE_LABEL_CLS}>Preview</p>
    <p className={`text-sm ${ready ? 'text-emerald-300' : 'text-amber-300'}`}>{ready ? 'Ready' : 'Needs attention'}</p>
    <p className="text-xs text-slate-400">{props.wellCount} wells · {props.datasetCount} datasets · {props.zoneMode === 'zones' ? `${props.zoneCount} zones` : 'full interval'}</p>
  </div>
}

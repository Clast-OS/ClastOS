import { SCOPE_CARD_CLS } from './scopeQueryTypes'

interface Props {
  matchedDatasetCount: number
  matchedWellCount: number
  totalWells: number
  zoneCount: number
  zoneMode: string
}

export function ScopeSummaryStats(props: Props) {
  const items = [
    ['Project wells', `${props.totalWells}`],
    ['Matched wells', `${props.matchedWellCount}`],
    ['Datasets', `${props.matchedDatasetCount}`],
    ['Mode', props.zoneMode === 'zones' ? `Zones (${props.zoneCount})` : 'Full dataset'],
  ]
  return <div className="grid grid-cols-2 gap-2">
    {items.map(([label, value]) => <div key={label} className={SCOPE_CARD_CLS}>
      <p className="text-[10px] uppercase tracking-widest text-slate-500">{label}</p>
      <p className="text-lg font-medium text-slate-100">{value}</p>
    </div>)}
  </div>
}

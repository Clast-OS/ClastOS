import type { VshaleConfig, VshalePreviewRow } from './vshaleConfig'
import { rowConfig } from './vshaleConfig'
import { sourceValue, type EndpointStats } from './vshaleStats'

interface Props { rows: VshalePreviewRow[]; config: VshaleConfig; stats: Record<string, EndpointStats | null>; globalStats: EndpointStats | null }
const valueText = (value: number | null) => value == null ? '...' : value.toFixed(1)
const methodLabel = (value: string) => ({
  linear: 'Linear',
  larionov_old: 'Larionov (older rocks)',
  larionov_young: 'Larionov (younger rocks)',
  clavier: 'Clavier',
  steiber: 'Stieber',
}[value] ?? value)

export function VshalePreviewRows({ rows, config, stats, globalStats }: Props) {
  return (
    <div className="rounded-[6px] border border-[#1E2530] bg-[#0D1117]">
      <div className="grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 border-b border-[#1E2530] px-3 py-2 text-[10px] uppercase tracking-widest text-slate-500">
        <span>Well</span><span>Zone</span><span>GR Min</span><span>GR Max</span><span>Method</span>
      </div>
      {rows.map((row) => {
        const current = rowConfig(config, row.key)
        const local = stats[row.key] ?? null
        const grMin = sourceValue(current.gr_min_source, local, globalStats, current.gr_min_manual)
        const grMax = sourceValue(current.gr_max_source, local, globalStats, current.gr_max_manual)
        return <div key={row.key} className="grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 px-3 py-2 text-[11px] text-slate-200">
          <span className="truncate font-semibold">{row.wellName}</span>
          <span className="truncate">{row.zoneName}</span>
          <span><strong>{valueText(grMin)}</strong></span>
          <span><strong>{valueText(grMax)}</strong></span>
          <span className="truncate">{methodLabel(current.method)}</span>
        </div>
      })}
      {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">Connect a Scope node with GR-resolvable wells to preview endpoints.</p>}
    </div>
  )
}

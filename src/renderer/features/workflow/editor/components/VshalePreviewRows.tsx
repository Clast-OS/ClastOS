import type { VshaleConfig, VshalePreviewRow, VshaleRowOverride } from './vshaleConfig'
import { rowConfig } from './vshaleConfig'
import type { EndpointStats } from './vshaleStats'
import { VshaleEndpointValueCell } from './VshaleEndpointValueCell'
import { VshaleMethodCell } from './VshaleMethodCell'

interface Props { rows: VshalePreviewRow[]; config: VshaleConfig; stats: Record<string, EndpointStats | null>; globalStats: EndpointStats | null; onRowChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void; onPropagateZone: (key: string, patch: VshaleRowOverride) => void }

export function VshalePreviewRows({ rows, config, stats, globalStats, onRowChange, onPropagate, onPropagateZone }: Props) {
  return (
    <div className="rounded-[6px] border border-elevated bg-base">
      <div className="grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 border-b border-elevated px-3 py-2 text-[10px] uppercase tracking-widest text-slate-500 items-center">
        <span>Well</span><span>Zone</span><span>GR Min</span><span>GR Max</span><span>Method</span>
      </div>
      {rows.map((row) => {
        const current = rowConfig(config, row.key)
        const rowOverride = config.endpoint_overrides?.[row.key]
        const local = stats[row.key] ?? null
        return <div key={row.key} className={`grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 px-3 py-2 text-[11px] text-slate-200 items-center ${rowOverride ? 'border-l border-accentColor bg-base/40' : ''}`}>
          <span className="truncate font-semibold">{row.wellName}</span>
          <span className="truncate">{row.zoneName}</span>
          <VshaleEndpointValueCell rowKey={row.key} kind="min" config={current} rowOverride={rowOverride} stats={local} globalStats={globalStats} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
          <VshaleEndpointValueCell rowKey={row.key} kind="max" config={current} rowOverride={rowOverride} stats={local} globalStats={globalStats} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
          <VshaleMethodCell rowKey={row.key} method={current.method} rowOverride={rowOverride} onChange={onRowChange} onPropagate={onPropagate} />
        </div>
      })}
      {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">Connect a Scope node with GR-resolvable wells to preview endpoints.</p>}
    </div>
  )
}

import type { UserNodeMethod } from '../../features/user-nodes/types'
import type { EndpointStats } from './vshaleStats'
import type { VshalePreviewRow, VshaleRowOverride } from './vshaleConfig'
import { VshaleEndpointValueCell } from './VshaleEndpointValueCell'
import { UserNodeMethodOverrideCell } from './UserNodeMethodOverrideCell'
import { asVshaleConfig, type UserNodeEndpointConfig } from './userNodeEndpointConfig'

interface Props { rows: VshalePreviewRow[]; config: UserNodeEndpointConfig; stats: Record<string, EndpointStats | null>; globalStats: EndpointStats | null; methods: UserNodeMethod[]; onRowChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void; onPropagateZone: (key: string, patch: VshaleRowOverride) => void }

export function UserNodeEndpointPreviewRows({ rows, config, stats, globalStats, methods, onRowChange, onPropagate, onPropagateZone }: Props) {
  return <div className="rounded-[6px] border border-elevated bg-base">
    <div className="grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 border-b border-elevated px-3 py-2 text-[10px] uppercase tracking-widest text-slate-500">
      <span>Well</span><span>Zone</span><span>GR Min</span><span>GR Max</span><span>Method</span>
    </div>
    {rows.map((row) => {
      const rowOverride = config.endpoint_overrides[row.key]
      const current = rowOverride ? { ...config, ...rowOverride } : config
      return <div key={row.key} className={`grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 px-3 py-2 text-[11px] text-slate-200 ${rowOverride ? 'border-l border-accentColor bg-base/40' : ''}`}>
        <span className="truncate font-semibold">{row.wellName}</span><span className="truncate">{row.zoneName}</span>
        <VshaleEndpointValueCell rowKey={row.key} kind="min" config={asVshaleConfig(current)} rowOverride={rowOverride} stats={stats[row.key] ?? null} globalStats={globalStats} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
        <VshaleEndpointValueCell rowKey={row.key} kind="max" config={asVshaleConfig(current)} rowOverride={rowOverride} stats={stats[row.key] ?? null} globalStats={globalStats} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
        <UserNodeMethodOverrideCell rowKey={row.key} method={current.method} methods={methods} rowOverride={rowOverride} onChange={onRowChange} onPropagate={onPropagate} />
      </div>
    })}
    {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">Connect a Scope node with GR-resolvable wells to preview endpoints.</p>}
  </div>
}

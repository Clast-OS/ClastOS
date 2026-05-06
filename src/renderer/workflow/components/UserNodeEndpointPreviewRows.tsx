import type { UserNodeMethod } from '../../features/user-nodes/types'
import type { EndpointStats } from './vshaleStats'
import type { VshalePreviewRow, VshaleRowOverride } from './vshaleConfig'
import { VshaleEndpointValueCell } from './VshaleEndpointValueCell'
import { UserNodeMethodOverrideCell } from './UserNodeMethodOverrideCell'
import { asVshaleConfig, type UserNodeEndpointConfig } from './userNodeEndpointConfig'

interface Props { rows: VshalePreviewRow[]; config: UserNodeEndpointConfig; stats: Record<string, EndpointStats | null>; globalStats: EndpointStats | null; methods: UserNodeMethod[]; onRowChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void; onPropagateZone: (key: string, patch: VshaleRowOverride) => void }

export function UserNodeEndpointPreviewRows({ rows, config, stats, globalStats, methods, onRowChange, onPropagate, onPropagateZone }: Props) {
  const grid = { gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }
  return <div className="rounded-[6px] border border-elevated bg-base">
    <div className="grid gap-4 border-b border-elevated px-3 py-2 text-[10px] uppercase tracking-normal text-slate-500 items-center" style={grid}>
      <span className="min-w-0 text-left">Well</span><span className="min-w-0 text-left">Zone</span><span className="min-w-0 text-left">{config.min.label}</span><span className="min-w-0 text-left">{config.max.label}</span><span className="min-w-0 text-left">Method</span>
    </div>
    {rows.map((row) => {
      const rowOverride = config.endpoint_overrides[row.key]
      const min = { ...config.min, source: (rowOverride?.[config.min.sourceId] as typeof config.min.source | undefined) ?? config.min.source, manual: (rowOverride?.[config.min.manualId] as number | null | undefined) ?? config.min.manual }
      const max = { ...config.max, source: (rowOverride?.[config.max.sourceId] as typeof config.max.source | undefined) ?? config.max.source, manual: (rowOverride?.[config.max.manualId] as number | null | undefined) ?? config.max.manual }
      const method = typeof rowOverride?.method === 'string' ? rowOverride.method : config.method
      return <div key={row.key} className={`grid gap-4 px-3 py-2 text-[11px] font-semibold text-slate-200 items-center ${rowOverride ? 'border-l border-accentColor bg-base/40' : ''}`} style={grid}>
        <span className="min-w-0 truncate text-left">{row.wellName}</span><span className="min-w-0 truncate text-left">{row.zoneName}</span>
        <VshaleEndpointValueCell rowKey={row.key} kind="min" config={asVshaleConfig(config)} rowOverride={rowOverride} sourceKey={config.min.sourceId} manualKey={config.min.manualId} options={config.min.options} source={min.source} manual={min.manual} stats={stats[row.key] ?? null} globalStats={globalStats} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
        <VshaleEndpointValueCell rowKey={row.key} kind="max" config={asVshaleConfig(config)} rowOverride={rowOverride} sourceKey={config.max.sourceId} manualKey={config.max.manualId} options={config.max.options} source={max.source} manual={max.manual} stats={stats[row.key] ?? null} globalStats={globalStats} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
        <UserNodeMethodOverrideCell rowKey={row.key} method={method} methods={methods} rowOverride={rowOverride} onChange={onRowChange} onPropagate={onPropagate} />
      </div>
    })}
    {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">Connect a Scope node with resolvable curve inputs to preview endpoints.</p>}
  </div>
}

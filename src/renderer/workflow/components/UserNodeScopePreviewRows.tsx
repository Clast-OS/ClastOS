import type { UserNodeMethod } from '../../features/user-nodes/types'
import type { VshaleRowOverride } from './vshaleConfig'
import type { EndpointStats } from './vshaleStats'
import { UserNodeMethodOverrideCell } from './UserNodeMethodOverrideCell'
import type { UserNodeScopeRow } from './resolveUserNodeScopeRows'
import { UserNodeScopeValueCell } from './UserNodeScopeValueCell'
import type { UserNodeScopeConfig } from './userNodeScopeConfig'

interface Props { rows: UserNodeScopeRow[]; config: UserNodeScopeConfig; methods: UserNodeMethod[]; byRow: Record<string, Record<string, EndpointStats | null>>; globalByParam: Record<string, EndpointStats | null>; onRowChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void; onPropagateZone: (key: string, patch: VshaleRowOverride) => void }

export function UserNodeScopePreviewRows({ rows, config, methods, byRow, globalByParam, onRowChange, onPropagate, onPropagateZone }: Props) {
  const showMethod = methods.length > 0 && config.method
  const grid = { gridTemplateColumns: `repeat(${2 + config.fields.length + (showMethod ? 1 : 0)}, minmax(0, 1fr))` }
  return <div className="rounded-[6px] border border-elevated bg-base">
    <div className="grid gap-4 border-b border-elevated px-3 py-2 text-[10px] uppercase tracking-normal text-slate-500 items-center" style={grid}>
      <span className="min-w-0 text-left">Well</span><span className="min-w-0 text-left">Zone</span>{config.fields.map((field) => <span key={field.param.id} className="min-w-0 text-left">{field.param.label}</span>)}{showMethod && <span className="min-w-0 text-left">Method</span>}
    </div>
    {rows.map((row) => {
      const rowOverride = config.endpoint_overrides[row.key]
      return <div key={row.key} className={`grid gap-4 px-3 py-2 text-[11px] font-semibold text-slate-200 items-center ${rowOverride ? 'border-l border-accentColor bg-base/40' : ''}`} style={grid}>
        <span className="min-w-0 truncate text-left">{row.wellName}</span><span className="min-w-0 truncate text-left">{row.zoneName}</span>
        {config.fields.map((field) => <UserNodeScopeValueCell key={field.param.id} rowKey={row.key} field={field} rowOverride={rowOverride} stats={byRow[row.key]?.[field.param.id] ?? null} globalStats={globalByParam[field.param.id] ?? null} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />)}
        {showMethod && <UserNodeMethodOverrideCell rowKey={row.key} method={config.method ?? methods[0]?.id ?? ''} methods={methods} rowOverride={rowOverride} onChange={onRowChange} onPropagate={onPropagate} />}
      </div>
    })}
  </div>
}

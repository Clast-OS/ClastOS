import type { PhitConfig, PhitPreviewRow, PhitRowOverride } from './phitConfig'
import { rowConfig } from './phitConfig'
import type { PhitRowStats } from './usePhitStats'
import { PhitRhoMfCell } from './PhitRhoMfCell'

interface Props {
  rows: PhitPreviewRow[]
  config: PhitConfig
  stats: Record<string, PhitRowStats | null>
  onRowChange: (key: string, patch: PhitRowOverride) => void
  onPropagate: (key: string, patch: PhitRowOverride, direction: 'up' | 'down') => void
  onPropagateZone: (key: string, patch: PhitRowOverride) => void
}

export function PhitPreviewRows({ rows, config, stats, onRowChange, onPropagate, onPropagateZone }: Props) {
  return (
    <div className="rounded-[6px] border border-elevated bg-base">
      <div className="grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 border-b border-elevated px-3 py-2 text-[10px] uppercase tracking-widest text-slate-500 items-center">
        <span>Well</span><span>Zone</span><span>Density</span><span>Neutron</span><span>RhoMF</span>
      </div>
      {rows.map((row) => {
        const current = rowConfig(config, row.key)
        const rowOverride = config.row_overrides?.[row.key]
        const local = stats[row.key] ?? null
        return <div key={row.key} className={`grid grid-cols-[1fr,1fr,1fr,1fr,1fr] gap-2 px-3 py-2 text-[11px] text-slate-200 items-center ${rowOverride ? 'border-l border-accentColor bg-base/40' : ''}`}>
          <span className="truncate font-semibold">{row.wellName}</span>
          <span className="truncate">{row.zoneName}</span>
          <span className="truncate" title={row.densityCurveName}>{row.densityCurveName}{local != null && <span className="block text-[10px] text-slate-500">{local.pairedCount} paired</span>}</span>
          <span className="truncate" title={row.neutronCurveName}>{row.neutronCurveName}</span>
          <PhitRhoMfCell rowKey={row.key} value={current.rhoMf} rowOverride={rowOverride} onChange={onRowChange} onPropagate={onPropagate} onPropagateZone={onPropagateZone} />
        </div>
      })}
      {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">Connect a Scope node with density + neutron wells to preview pairs.</p>}
    </div>
  )
}

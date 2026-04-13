import type { VshaleConfig, VshalePreviewRow, VshaleRowOverride } from './vshaleConfig'
import { GR_MAX_OPTIONS, GR_MIN_OPTIONS, METHOD_OPTIONS, rowConfig } from './vshaleConfig'
import { sourceValue, type EndpointStats } from './vshaleStats'

interface Props { rows: VshalePreviewRow[]; config: VshaleConfig; stats: Record<string, EndpointStats | null>; globalStats: EndpointStats | null; overrides: Record<string, VshaleRowOverride>; onChange: (key: string, patch: VshaleRowOverride) => void }
const valueText = (value: number | null) => value == null ? '...' : value.toFixed(1)

export function VshaleEndpointTable({ rows, config, stats, globalStats, overrides, onChange }: Props) {
  return <div className="rounded-[6px] border border-[#1E2530] bg-[#0D1117]">
    <div className="grid grid-cols-[1fr,1fr,1.2fr,1.2fr,1fr] gap-2 border-b border-[#1E2530] px-3 py-2 text-[10px] uppercase tracking-widest text-slate-500"><span>Well</span><span>Zone</span><span>GR Min</span><span>GR Max</span><span>Method</span></div>
    {rows.map((row) => {
      const current = rowConfig({ ...config, endpoint_overrides: overrides }, row.key)
      const local = stats[row.key] ?? null
      const grMin = sourceValue(current.gr_min_source, local, globalStats, current.gr_min_manual)
      const grMax = sourceValue(current.gr_max_source, local, globalStats, current.gr_max_manual)
      return <div key={row.key} className="grid grid-cols-[1fr,1fr,1.2fr,1.2fr,1fr] gap-2 border-t border-[#111827] px-3 py-2 text-[11px] text-slate-200">
        <span className="truncate font-semibold">{row.wellName}</span>
        <span className="truncate">{row.zoneName}</span>
        <div className="space-y-1"><strong>{valueText(grMin)}</strong><select value={current.gr_min_source} onChange={(e) => onChange(row.key, { ...overrides[row.key], gr_min_source: e.target.value as VshaleConfig['gr_min_source'] })} className="w-full rounded-[4px] border border-[#1E2530] bg-[#111827] px-2 py-1 text-[10px] text-slate-200">{GR_MIN_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>{current.gr_min_source === 'manual' && <input type="number" value={current.gr_min_manual ?? ''} onChange={(e) => onChange(row.key, { ...overrides[row.key], gr_min_manual: e.target.value ? Number(e.target.value) : null })} className="w-full rounded-[4px] border border-[#1E2530] bg-[#111827] px-2 py-1 text-[10px] text-slate-200" />}</div>
        <div className="space-y-1"><strong>{valueText(grMax)}</strong><select value={current.gr_max_source} onChange={(e) => onChange(row.key, { ...overrides[row.key], gr_max_source: e.target.value as VshaleConfig['gr_max_source'] })} className="w-full rounded-[4px] border border-[#1E2530] bg-[#111827] px-2 py-1 text-[10px] text-slate-200">{GR_MAX_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>{current.gr_max_source === 'manual' && <input type="number" value={current.gr_max_manual ?? ''} onChange={(e) => onChange(row.key, { ...overrides[row.key], gr_max_manual: e.target.value ? Number(e.target.value) : null })} className="w-full rounded-[4px] border border-[#1E2530] bg-[#111827] px-2 py-1 text-[10px] text-slate-200" />}</div>
        <select value={current.method} onChange={(e) => onChange(row.key, { ...overrides[row.key], method: e.target.value })} className="h-fit rounded-[4px] border border-[#1E2530] bg-[#111827] px-2 py-1 text-[10px] text-slate-200">{METHOD_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </div>
    })}
    {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">No endpoint rows match the current search.</p>}
  </div>
}

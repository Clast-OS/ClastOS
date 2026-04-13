import { useMemo, useState } from 'react'
import type { VshaleConfig, VshalePreviewRow } from './vshaleConfig'
import { useVshaleStats } from './useVshaleStats'
import { VshaleEndpointTable } from './VshaleEndpointTable'

interface Props { rows: VshalePreviewRow[]; config: VshaleConfig; onClose: () => void; onCommit: (overrides: VshaleConfig['endpoint_overrides']) => void }

export function VshaleEndpointsModal({ rows, config, onClose, onCommit }: Props) {
  const [query, setQuery] = useState('')
  const [overrides, setOverrides] = useState(config.endpoint_overrides ?? {})
  const filtered = useMemo(() => rows.filter((row) => `${row.wellName} ${row.zoneName}`.toLowerCase().includes(query.trim().toLowerCase())), [query, rows])
  const { byRow, globalStats } = useVshaleStats(filtered.slice(0, 25))
  const dirty = JSON.stringify(overrides) !== JSON.stringify(config.endpoint_overrides ?? {})
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="flex max-h-[85vh] w-[min(1100px,92vw)] flex-col rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-4">
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-sm font-semibold text-white">GR Endpoints</p><p className="text-[11px] text-slate-500">{filtered.length} endpoints in current preview scope{dirty ? ' • Unsaved changes' : ''}</p></div>
          <button type="button" onClick={onClose} className="rounded-[6px] border border-[#1E2530] px-3 py-1 text-xs text-slate-300">Close</button>
        </div>
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search wells or zones" className="mt-3 w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-3 py-2 text-sm text-slate-200" />
        <div className="mt-3 overflow-y-auto"><VshaleEndpointTable rows={filtered.slice(0, 50)} config={config} stats={byRow} globalStats={globalStats} overrides={overrides} onChange={(key, patch) => setOverrides((current) => ({ ...current, [key]: patch }))} /></div>
        <div className="mt-3 flex items-center justify-between gap-3"><p className="text-[11px] text-slate-500">This slice stores row-level draft overrides in the Vshale node config on commit.</p><div className="flex gap-2"><button type="button" onClick={onClose} className="rounded-[6px] border border-[#1E2530] px-3 py-1 text-xs text-slate-300">Cancel</button><button type="button" onClick={() => { onCommit(overrides); onClose() }} className="rounded-[6px] bg-[#2563EB] px-3 py-1 text-xs font-medium text-white">Commit Changes</button></div></div>
      </div>
    </div>
  )
}

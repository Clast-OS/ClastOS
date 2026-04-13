import { useMemo, useState } from 'react'
import type { VshaleConfig, VshalePreviewRow } from './vshaleConfig'
import { useVshaleStats } from './useVshaleStats'
import { VshalePreviewRows } from './VshalePreviewRows'

interface Props { rows: VshalePreviewRow[]; config: VshaleConfig; onClose: () => void }

export function VshaleEndpointsModal({ rows, config, onClose }: Props) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => rows.filter((row) => `${row.wellName} ${row.zoneName}`.toLowerCase().includes(query.trim().toLowerCase())), [query, rows])
  const { byRow, globalStats } = useVshaleStats(filtered.slice(0, 25))
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="flex max-h-[85vh] w-[min(1100px,92vw)] flex-col rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-4">
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-sm font-semibold text-white">GR Endpoints</p><p className="text-[11px] text-slate-500">{filtered.length} endpoints in current preview scope</p></div>
          <button type="button" onClick={onClose} className="rounded-[6px] border border-[#1E2530] px-3 py-1 text-xs text-slate-300">Close</button>
        </div>
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search wells or zones" className="mt-3 w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-3 py-2 text-sm text-slate-200" />
        <div className="mt-3 overflow-y-auto"><VshalePreviewRows rows={filtered.slice(0, 50)} config={config} stats={byRow} globalStats={globalStats} /></div>
        <p className="mt-3 text-[11px] text-slate-500">First slice: browseable endpoint preview. Row-level editing, save, overview analytics, and canvas preview come next.</p>
      </div>
    </div>
  )
}

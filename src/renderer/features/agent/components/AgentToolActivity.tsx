import { useState } from 'react'
import { buildToolEventRows, type ToolEventRow } from './toolEventSummary'
import type { AgentEvent } from '../types'

function statusColor(status: string | undefined) {
  if (status === 'error') return 'text-red-400'
  if (status === 'rejected') return 'text-amber-400'
  return 'text-emerald-400'
}

function statusDot(status: string | undefined) {
  if (status === 'error') return 'bg-red-500'
  if (status === 'rejected') return 'bg-amber-400'
  return 'bg-emerald-400'
}

function ToolEventRowItem({ row }: { row: ToolEventRow }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div>
      <button
        onClick={() => row.hasDetail && setExpanded((p) => !p)}
        className={`flex w-full items-center gap-2 text-left text-xs ${row.hasDetail ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot(row.status)}`} />
        <span className={`font-mono ${statusColor(row.status)}`}>{row.name}</span>
        {row.count > 1 && <span className="rounded bg-[#11161F] px-1.5 py-0.5 text-[10px] text-text-secondary">x{row.count}</span>}
        {row.summary && <span className="ml-auto truncate text-text-disabled">{row.summary}</span>}
        {row.hasDetail && <span className="ml-1 shrink-0 text-text-disabled">{expanded ? '▴' : '▾'}</span>}
      </button>
      {expanded && row.hasDetail && (
        <pre className="mt-1 max-h-40 overflow-auto rounded bg-base p-2 text-[10px] text-text-secondary">
          {JSON.stringify(row.content, null, 2)}
        </pre>
      )}
    </div>
  )
}

export function AgentToolActivity({ toolEvents }: { toolEvents: AgentEvent[] }) {
  const [showBackgroundTools, setShowBackgroundTools] = useState(false)
  const { rows, hiddenCount } = buildToolEventRows(toolEvents)
  const visibleRows = showBackgroundTools ? rows : rows.filter((row) => !row.hidden)
  if (visibleRows.length === 0 && hiddenCount === 0) return null
  return (
    <div className="rounded-[6px] border border-elevated bg-[#0B0F17] p-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-wide text-text-disabled">Tool Activity</div>
        {hiddenCount > 0 && (
          <button className="text-[11px] text-text-muted hover:text-text-secondary" onClick={() => setShowBackgroundTools((prev) => !prev)}>
            {showBackgroundTools ? 'Hide background steps' : `Show ${hiddenCount} background step${hiddenCount === 1 ? '' : 's'}`}
          </button>
        )}
      </div>
      <div className="space-y-1.5">
        {visibleRows.map((row, i) => <ToolEventRowItem key={`${row.name}-${row.summary}-${i}`} row={row} />)}
      </div>
    </div>
  )
}

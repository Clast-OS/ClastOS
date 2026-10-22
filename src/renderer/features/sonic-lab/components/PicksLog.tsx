import type { PicksResult } from '../api'

interface PicksLogProps {
  picks: PicksResult | null
  mode: 'R' | 'T'
}

const MAX_ROWS = 600

/**
 * Pick log for the current run.
 *
 * Rows are rendered as a plain table: a 6000-level log is 6000 rows, which the
 * browser handles, but the visible window is capped so the panel stays snappy.
 * The RT difference is computed here rather than fetched, because both modes
 * share one depth axis.
 */
export default function PicksLog({ picks }: PicksLogProps) {
  if (!picks) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-500">
        Run STC to populate the pick log.
      </div>
    )
  }

  const rows = picks.depth_m.slice(0, MAX_ROWS)
  const accepted = picks.P.filter((value) => value !== null).length

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-4 border-b border-slate-800 px-3 py-1.5 text-[11px] text-slate-400">
        <span>
          <span className="text-slate-200">{accepted}</span> P picks
        </span>
        <span>
          <span className="text-slate-200">{picks.count}</span> levels
        </span>
        <span>stride {picks.stride}</span>
        {rows.length < picks.depth_m.length ? (
          <span className="text-amber-400">showing first {rows.length}</span>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead className="sticky top-0 bg-[#111a33] text-left text-slate-400">
            <tr>
              <th className="px-2 py-1 font-medium">Depth (m)</th>
              <th className="px-2 py-1 font-medium">P (us/ft)</th>
              <th className="px-2 py-1 font-medium">S (us/ft)</th>
              <th className="px-2 py-1 font-medium">P coh</th>
              <th className="px-2 py-1 font-medium">S coh</th>
              <th className="px-2 py-1 font-medium">Raw P</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((depth, index) => {
              const p = picks.P[index]
              const raw = picks.P_despiked?.[index] ?? null
              const jumped = p !== null && raw !== null && Math.abs(p - raw) > 0.5
              return (
                <tr key={`${depth}-${index}`} className="border-t border-slate-800/60">
                  <td className="px-2 py-0.5 font-mono text-slate-300">{depth.toFixed(2)}</td>
                  <td className="px-2 py-0.5 font-mono text-sky-300">{format(p)}</td>
                  <td className="px-2 py-0.5 font-mono text-emerald-300">{format(picks.S[index])}</td>
                  <td className="px-2 py-0.5 font-mono text-slate-400">{format(picks.P_coh[index], 2)}</td>
                  <td className="px-2 py-0.5 font-mono text-slate-400">{format(picks.S_coh[index], 2)}</td>
                  <td
                    className={`px-2 py-0.5 font-mono ${jumped ? 'text-amber-400' : 'text-slate-600'}`}
                  >
                    {format(raw)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function format(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

interface QcTableRow {
  well: string;
  curve: string;
  measurement: string;
  valid: number;
  total: number;
  missing: number;
  gaps: number;
  outliers: number;
  flags: string[];
}

/** Pull table rows out of a QC node `outputs` blob. Pure. */
export function qcSummaryRows(outputs: unknown): QcTableRow[] {
  if (!outputs || typeof outputs !== 'object') return [];
  const summary = (outputs as Record<string, unknown>).summary;
  if (!summary || typeof summary !== 'object') return [];
  const curves = (summary as Record<string, unknown>).curves;
  if (!Array.isArray(curves)) return [];
  return curves.flatMap((curve) => {
    if (!curve || typeof curve !== 'object') return [];
    const record = curve as Record<string, unknown>;
    if (typeof record.curve_name !== 'string') return [];
    const stats = (record.stats ?? {}) as Record<string, unknown>;
    const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
    return [{
      well: typeof record.well_name === 'string' ? record.well_name : '',
      curve: record.curve_name,
      measurement: typeof record.measurement === 'string' ? record.measurement : '—',
      valid: number(record.valid_count),
      total: number(record.sample_count),
      missing: number(record.missing_count),
      gaps: number(stats.depth_gap_count),
      outliers: number(stats.outlier_count),
      flags: Array.isArray(record.flags) ? record.flags.filter((flag): flag is string => typeof flag === 'string') : [],
    }];
  });
}

const FLAG_LABELS: Record<string, string> = {
  missing_samples: 'MISS',
  depth_gaps: 'GAP',
  outliers: 'OUT',
  out_of_range: 'RANGE',
  constant: 'CONST',
  empty: 'EMPTY',
};

/** Tabular QC report: one row per audited curve instead of plain text. */
export function QcSummaryTable({ outputs }: { outputs: unknown }) {
  const rows = qcSummaryRows(outputs);
  if (rows.length === 0) return null;
  const headers = ['Well', 'Curve', 'Measurement', 'Valid', 'Missing', 'Gaps', 'Outliers', 'Flags'];
  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-widest text-slate-500">Last run</p>
      <div className="overflow-x-auto rounded-[6px] border border-elevated">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-surface">
              {headers.map((header) => (
                <th key={header} className="whitespace-nowrap px-2 py-1 text-left font-medium uppercase tracking-wider text-slate-500">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.well}/${row.curve}`} className="border-t border-elevated">
                <td className="whitespace-nowrap px-2 py-1 text-slate-200">{row.well}</td>
                <td className="whitespace-nowrap px-2 py-1 font-mono text-slate-200">{row.curve}</td>
                <td className="whitespace-nowrap px-2 py-1 font-mono text-slate-400">{row.measurement || '—'}</td>
                <td className="whitespace-nowrap px-2 py-1 font-mono text-slate-200">{row.valid}/{row.total}</td>
                <td className={`whitespace-nowrap px-2 py-1 font-mono ${row.missing > 0 ? 'text-amber-300' : 'text-slate-500'}`}>{row.missing}</td>
                <td className={`whitespace-nowrap px-2 py-1 font-mono ${row.gaps > 0 ? 'text-amber-300' : 'text-slate-500'}`}>{row.gaps}</td>
                <td className={`whitespace-nowrap px-2 py-1 font-mono ${row.outliers > 0 ? 'text-amber-300' : 'text-slate-500'}`}>{row.outliers}</td>
                <td className="whitespace-nowrap px-2 py-1">
                  <span className="flex gap-1">
                    {row.flags.map((flag) => (
                      <span key={flag} title={flag.replace(/_/g, ' ')} className="rounded-[6px] bg-surface px-1 py-px font-mono text-[10px] text-slate-300">
                        {FLAG_LABELS[flag] ?? flag.toUpperCase()}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

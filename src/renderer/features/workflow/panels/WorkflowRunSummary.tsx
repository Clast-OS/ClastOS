interface Props {
  summary: unknown;
}

/**
 * Read-only view of a completed node's `summary` output (QC Audit reports,
 * benchmark rankings, training summaries). The runner stores outputs on the
 * node; without this section a run finishes with nowhere to read the result.
 */
export function WorkflowRunSummary({ summary }: Props) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return null;
  const record = summary as Record<string, unknown>;
  const status = typeof record.status === 'string' ? record.status : null;
  const issues = Array.isArray(record.issues) ? record.issues.filter((item): item is string => typeof item === 'string') : [];
  const metrics = Object.entries(record).filter(
    ([key, value]) =>
      key !== 'status' && key !== 'issues' &&
      (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'),
  );
  if (!status && issues.length === 0 && metrics.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="text-xs uppercase tracking-widest text-slate-500">Last run</p>
      {status && (
        <p className={`text-xs font-medium ${status === 'ok' ? 'text-green-500' : 'text-amber-500'}`}>
          {status === 'ok' ? 'Passed' : status}
        </p>
      )}
      {metrics.length > 0 && (
        <div className="space-y-1">
          {metrics.map(([key, value]) => (
            <div key={key} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500">{humanize(key)}</span>
              <span className="font-mono text-slate-200">{String(value)}</span>
            </div>
          ))}
        </div>
      )}
      {issues.length > 0 && (
        <ul className="space-y-1">
          {issues.map((issue) => (
            <li key={issue} className="flex gap-2 text-[11px] text-amber-400/90">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
              <span className="leading-relaxed">{issue}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function humanize(key: string) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

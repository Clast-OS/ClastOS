/**
 * The keystone UI of the ImportWizard: one row per source column, with
 * the resolver's best guess pre-selected and a measurement dropdown for
 * overrides. Confidence + provenance are surfaced as a coloured badge so
 * the user can spot risky mappings at a glance.
 *
 * The grid is dumb — all state lives in importWizardStore. Each cell
 * subscribes to the store via a Zustand selector (per project rule).
 */
import { useMemo } from 'react';
import { useImportWizardStore } from '../store/importWizardStore';
import type { MappingRow, ResolverVia } from '../types';

const viaBadgeStyle = (via: ResolverVia, confidence: number): string => {
  if (via.startsWith('exact')) return 'bg-emerald-900/40 text-emerald-300 border-emerald-700';
  if (via.startsWith('norm')) return 'bg-sky-900/40 text-sky-300 border-sky-700';
  if (via === 'pwls_bridge') return 'bg-violet-900/40 text-violet-300 border-violet-700';
  if (via === 'pwls_unmapped') return 'bg-fuchsia-900/40 text-fuchsia-300 border-fuchsia-700';
  if (via.startsWith('token')) return 'bg-amber-900/40 text-amber-300 border-amber-700';
  if (confidence <= 0) return 'bg-rose-900/40 text-rose-300 border-rose-700';
  return 'bg-slate-800 text-slate-300 border-slate-700';
};

const badgeLabel = (via: ResolverVia): string => {
  if (via.startsWith('exact')) return 'exact';
  if (via.startsWith('norm')) return 'normalised';
  if (via === 'pwls_bridge') return 'PWLS';
  if (via === 'pwls_unmapped') return 'PWLS only';
  if (via.startsWith('token')) return 'guess';
  return 'unresolved';
};

const Row = ({ row }: { row: MappingRow }) => {
  const measurements = useImportWizardStore((s) => s.measurements);
  const setRowChoice = useImportWizardStore((s) => s.setRowChoice);
  const approveRow = useImportWizardStore((s) => s.approveRow);
  const toggleRejectRow = useImportWizardStore((s) => s.toggleRejectRow);
  return (
    <div className={`grid grid-cols-[1.6fr_1.8fr_0.8fr_0.9fr_0.7fr_0.6fr_0.6fr] gap-2 items-center px-3 py-2 border-b border-[#1f2630] text-[12px] ${row.rejected ? 'opacity-40 line-through' : ''}`}>
      <div className="font-mono text-slate-200 truncate" title={row.source_column}>{row.source_column}</div>
      <select
        value={row.user_choice ?? ''}
        onChange={(e) => setRowChoice(row.source_column, e.target.value || null)}
        className="bg-[#11161d] border border-[#2a3440] rounded-[6px] px-2 py-1 text-slate-100"
      >
        <option value="">— unresolved —</option>
        {measurements.map((m) => (
          <option key={m.measurement} value={m.measurement}>
            {m.display_name ?? m.pwls_name ?? m.measurement}
          </option>
        ))}
      </select>
      <div className="text-slate-400 truncate">{row.canonical_unit ?? '—'}</div>
      <div className={`inline-flex justify-center rounded-[6px] border px-2 py-1 ${viaBadgeStyle(row.resolved_via, row.confidence)}`}>
        {badgeLabel(row.resolved_via)}
      </div>
      <div className="text-slate-400 tabular-nums">{Math.round((row.confidence ?? 0) * 100)}%</div>
      <button
        type="button"
        onClick={() => approveRow(row.source_column)}
        className={`rounded-[6px] px-2 py-1 border ${row.approved ? 'border-emerald-700 bg-emerald-950/40 text-emerald-300' : 'border-[#2a3440] bg-[#11161d] text-slate-200 hover:bg-[#18212b]'}`}
      >
        OK
      </button>
      <button
        type="button"
        onClick={() => toggleRejectRow(row.source_column)}
        className={`rounded-[6px] px-2 py-1 border ${row.rejected ? 'border-rose-700 bg-rose-950/40 text-rose-300' : 'border-[#2a3440] bg-[#11161d] text-slate-200 hover:bg-[#18212b]'}`}
      >
        Skip
      </button>
    </div>
  );
};

export const ColumnMappingGrid = () => {
  const rows = useImportWizardStore((s) => s.rows);
  const approveAll = useImportWizardStore((s) => s.approveAll);

  const ordered = useMemo(
    () => [...rows].sort((a, b) => (a.approved === b.approved ? 0 : a.approved ? 1 : -1)),
    [rows],
  );

  if (!rows.length) return null;

  return (
    <div className="rounded-[6px] border border-[#2a3440] bg-[#0d1218] overflow-hidden">
      <div className="grid grid-cols-[1.6fr_1.8fr_0.8fr_0.9fr_0.7fr_0.6fr_0.6fr] gap-2 items-center px-3 py-2 border-b border-[#2a3440] text-[11px] uppercase tracking-wide text-slate-500">
        <div>Source column</div>
        <div>Measurement</div>
        <div>Unit</div>
        <div>Resolved via</div>
        <div>Confidence</div>
        <button type="button" onClick={approveAll} className="rounded-[6px] border border-[#2a3440] bg-[#11161d] px-2 py-1 text-slate-200 hover:bg-[#18212b]">
          OK all
        </button>
        <div />
      </div>
      {ordered.map((row) => (
        <Row key={row.source_column} row={row} />
      ))}
    </div>
  );
};

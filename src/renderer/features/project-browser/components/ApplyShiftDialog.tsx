import React, { useEffect, useState } from 'react';
import { fetchBackendJson } from '../../../lib/backendClient';
import { useProjectStore } from '../../../shared/stores/projectStore';

interface ShiftTable {
  table_id: string;
  table_name: string;
  well_id: string | null;
  anchors: [number, number][];
}

interface Props {
  open: boolean;
  targetType: 'dataset' | 'curve';
  targetId: string;
  targetName: string;
  onClose: () => void;
  onApplied?: (result: unknown) => void;
}

export const ApplyShiftDialog: React.FC<Props> = ({ open, targetType, targetId, targetName, onClose, onApplied }) => {
  const [tables, setTables] = useState<ShiftTable[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const refreshProjectBrowser = useProjectStore((st) => st.refreshProjectBrowser);
  const [createNew, setCreateNew] = useState(true);
  const [preserveSampling, setPreserveSampling] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    fetchBackendJson<{ tables: ShiftTable[] }>('/depth-shift/tables')
      .then((r: { tables: ShiftTable[] }) => { setTables(r.tables); if (r.tables.length) setSelected(r.tables[0].table_id); })
      .catch((e: unknown) => setMessage(e instanceof Error ? e.message : 'Failed to load tables'));
  }, [open]);

  if (!open) return null;

  const apply = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const body: Record<string, unknown> = { table_id: selected, mode: targetType === 'dataset' ? 'dataset' : 'curve', create_new_dataset: createNew, preserve_sampling: preserveSampling };
      if (targetType === 'dataset') body.target_dataset_id = targetId;
      else body.target_curve_id = targetId;
      const res = await fetchBackendJson<unknown>('/depth-shift/apply', { method: 'POST', body: JSON.stringify(body) });
      setMessage('Applied successfully.');
      try { await refreshProjectBrowser(); } catch (e) { console.warn('refresh failed', e); }
      onApplied?.(res);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Apply failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="flex w-[420px] flex-col gap-2 rounded-[6px] border border-elevated bg-surface p-3" onClick={(e) => e.stopPropagation()}>
        <div className="text-sm font-semibold text-white">Apply depth shift to {targetName}</div>
        {tables.length === 0 ? (
          <p className="text-xs text-text-secondary">No shift tables saved yet. Save one from the Depth Alignment pane.</p>
        ) : (
          <>
            <label className="text-xs text-slate-300">Shift table</label>
            <select className="rounded-[6px] border border-elevated bg-base px-2 py-1 text-sm text-white" value={selected} onChange={(e) => setSelected(e.target.value)}>
              {tables.map((t) => <option key={t.table_id} value={t.table_id}>{t.table_name}</option>)}
            </select>
          </>
        )}
        <label className="mb-1 flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={createNew} onChange={(e) => setCreateNew(e.target.checked)} />Create new dataset</label>
        <label className="mb-2 flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={preserveSampling} onChange={(e) => setPreserveSampling(e.target.checked)} />Preserve sampling rate</label>
        {message && <p className="text-[11px] text-red-400">{message}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="px-2 py-1 text-xs text-slate-400" onClick={onClose}>Close</button>
          <button type="button" className="rounded-[6px] bg-accentColor px-3 py-1 text-xs text-white" disabled={busy || !selected} onClick={apply}>
            {busy ? 'Applying…' : 'Apply'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ApplyShiftDialog;

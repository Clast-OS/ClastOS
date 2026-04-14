/**
 * Top-level container for the ImportWizard. Renders the inventory header,
 * a "drop a header row here" debug input (the real file-drop step lives
 * in a future iteration), the column mapping grid, and the commit
 * footer. Glue only — all logic lives in importWizardStore.
 */
import { useState } from 'react';
import { useImportWizardStore } from '../store/importWizardStore';
import { ColumnMappingGrid } from './ColumnMappingGrid';
import type { DatasetType } from '../types';

const DATASET_TYPES: { value: DatasetType; label: string }[] = [
  { value: 'rca', label: 'RCA' },
  { value: 'scal_relperm', label: 'SCAL relperm' },
  { value: 'scal_curve', label: 'SCAL curve / MICP' },
  { value: 'las', label: 'LAS' },
  { value: 'csv', label: 'CSV' },
];

export const ImportWizardPanel = () => {
  const opened = useImportWizardStore((s) => s.opened);
  const close = useImportWizardStore((s) => s.close);
  const state = useImportWizardStore((s) => s.state);
  const error = useImportWizardStore((s) => s.error);
  const inventory = useImportWizardStore((s) => s.inventory);
  const rows = useImportWizardStore((s) => s.rows);
  const reset = useImportWizardStore((s) => s.reset);
  const commitLearnings = useImportWizardStore((s) => s.commitLearnings);
  const commitDataset = useImportWizardStore((s) => s.commitDataset);
  const ingestCsv = useImportWizardStore((s) => s.ingestCsv);
  const ingestXlsx = useImportWizardStore((s) => s.ingestXlsx);
  const wells = useImportWizardStore((s) => s.wells);
  const selectedWellId = useImportWizardStore((s) => s.selectedWellId);
  const setSelectedWell = useImportWizardStore((s) => s.setSelectedWell);
  const validation = useImportWizardStore((s) => s.validation);
  const fingerprintHit = useImportWizardStore((s) => s.fingerprintHit);
  const duplicateWarning = useImportWizardStore((s) => s.duplicateWarning);

  const [datasetType, setDatasetType] = useState<DatasetType>('rca');
  const [labVendor, setLabVendor] = useState('');
  const [headerText, setHeaderText] = useState('');

  if (!opened) return null;

  const handleResolve = async () => {
    const cols = headerText
      .split(/[,\t;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (cols.length) {
      await useImportWizardStore.getState().resolveHeader(cols);
    }
  };

  const handleFile = async (file: File) => {
    if (file.name.toLowerCase().endsWith('.xlsx')) {
      await ingestXlsx(file, datasetType, labVendor);
      return;
    }
    const text = await file.text();
    await ingestCsv(text, file.name, datasetType, labVendor);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) await handleFile(file);
  };

  const topColumns = validation
    ? Object.entries(validation.per_column)
        .filter(([, v]) => (v?.suspect_count ?? 0) > 0)
        .sort((a, b) => (b[1].suspect_count ?? 0) - (a[1].suspect_count ?? 0))
        .slice(0, 5)
    : [];

  return (
    <div className="fixed inset-0 z-[160] bg-black/40 backdrop-blur-[1px] flex items-end justify-center">
      <div className="w-[min(1200px,96vw)] h-[min(88vh,900px)] mb-4 rounded-[6px] border border-[#2a3440] bg-[#0b1016] shadow-2xl flex flex-col overflow-hidden animate-[fadeIn_120ms_ease-out]">
        <div className="px-4 py-3 border-b border-[#2a3440] flex items-center justify-between">
          <div>
            <h2 className="text-[14px] font-semibold text-slate-100">Import Wizard</h2>
            <p className="text-[12px] text-slate-400">PWLS-backed column mapping for RCA / SCAL imports</p>
          </div>
          <button type="button" onClick={close} className="rounded-[6px] border border-[#2a3440] px-3 py-1.5 text-[12px] text-slate-200 hover:bg-[#11161d]">
            Close
          </button>
        </div>

        <div className="px-4 py-3 border-b border-[#2a3440] grid grid-cols-[auto_auto_1fr_auto] gap-3 items-center text-[12px]">
          <label className="flex items-center gap-2 text-slate-300">
            <span>Type</span>
            <select value={datasetType} onChange={(e) => setDatasetType(e.target.value as DatasetType)} className="bg-[#11161d] border border-[#2a3440] rounded-[6px] px-2 py-1">
              {DATASET_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <span>Target well</span>
            <select value={selectedWellId ?? ''} onChange={(e) => setSelectedWell(e.target.value || null)} className="bg-[#11161d] border border-[#2a3440] rounded-[6px] px-2 py-1 min-w-[220px]">
              <option value="">— project-level —</option>
              {wells.map((w) => <option key={w.well_id} value={w.well_id}>{w.well_name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <span>Lab vendor</span>
            <input value={labVendor} onChange={(e) => setLabVendor(e.target.value)} placeholder="Core Labs, Weatherford…" className="w-full bg-[#11161d] border border-[#2a3440] rounded-[6px] px-2 py-1 text-slate-100" />
          </label>
          <div className="justify-self-end flex gap-2 text-[11px] text-slate-400">
            <span className="rounded-[999px] bg-[#11161d] border border-[#2a3440] px-2 py-1">wells {inventory?.wells ?? '—'}</span>
            <span className="rounded-[999px] bg-[#11161d] border border-[#2a3440] px-2 py-1">datasets {inventory?.datasets ?? '—'}</span>
            <span className="rounded-[999px] bg-[#11161d] border border-[#2a3440] px-2 py-1">curves {inventory?.curves ?? '—'}</span>
          </div>
        </div>

        <div className="px-4 py-3 border-b border-[#2a3440] grid grid-cols-[1fr_auto] gap-3 items-start">
          <div className="space-y-2">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="rounded-[6px] border border-dashed border-[#334155] bg-[#0f1720] px-3 py-4 text-[12px] text-slate-300"
            >
              <p>Drop a CSV / TSV / XLSX file here, or choose one below.</p>
              <input
                type="file"
                accept=".csv,.tsv,.txt,.xlsx"
                className="mt-3 block text-[12px] text-slate-300"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
            </div>
            <div className="flex gap-2">
              <input
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                placeholder="Debug: paste a header row here (comma/tab/semicolon separated)"
                className="flex-1 bg-[#11161d] border border-[#2a3440] rounded-[6px] px-3 py-2 text-[12px] text-slate-100"
              />
              <button type="button" onClick={() => void handleResolve()} className="rounded-[6px] border border-[#2a3440] bg-[#11161d] px-3 py-2 text-[12px] text-slate-200 hover:bg-[#18212b]">
                Resolve header
              </button>
            </div>
          </div>
          <div className="text-[12px] text-slate-400">
            {state === 'resolving' ? 'Resolving…' : error ? `Error: ${error}` : `${rows.length} mapped columns`}
          </div>
        </div>

        {fingerprintHit && (
          <div className="mx-4 mt-3 rounded-[6px] border border-sky-800 bg-sky-950/30 px-3 py-2 text-[12px] text-sky-200">
            Fingerprint match — reused mapping from a previous import
            {fingerprintHit.import_count ? ` (seen ${fingerprintHit.import_count}×` : ''}
            {fingerprintHit.dataset_type ? ` as ${fingerprintHit.dataset_type}` : ''}
            {fingerprintHit.import_count ? ')' : ''}.
          </div>
        )}

        {duplicateWarning && (
          <div className="mx-4 mt-3 rounded-[6px] border border-amber-800 bg-amber-950/30 px-3 py-2 text-[12px] text-amber-200 flex items-center justify-between gap-3">
            <div>
              Duplicate import detected
              {duplicateWarning.import_count ? ` — similar file seen ${duplicateWarning.import_count}×` : ''}.
            </div>
            <button
              type="button"
              onClick={() => void commitDataset(undefined, true)}
              className="rounded-[6px] border border-amber-700 bg-amber-900/30 px-3 py-1.5 text-[12px] text-amber-100 hover:bg-amber-900/50"
            >
              Import anyway
            </button>
          </div>
        )}

        {validation && (
          <div className={`mx-4 mt-3 rounded-[6px] border px-3 py-2 text-[12px] ${validation.suspect_rows > 0 ? 'border-amber-800 bg-amber-950/30 text-amber-200' : 'border-emerald-800 bg-emerald-950/30 text-emerald-200'}`}>
            <div>
              {validation.total_rows - validation.suspect_rows}/{validation.total_rows} rows clean
              {validation.suspect_rows > 0 ? ` · ${validation.suspect_rows} suspect (out-of-range)` : ''}
            </div>
            {topColumns.length > 0 && (
              <div className="mt-1 text-amber-100/90">
                {topColumns.map(([name, v]) => `${name} (${v.suspect_count})`).join(' · ')}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 overflow-auto px-4 py-3">
          <ColumnMappingGrid />
        </div>

        <div className="px-4 py-3 border-t border-[#2a3440] flex items-center justify-between">
          <button type="button" onClick={reset} className="rounded-[6px] border border-[#2a3440] px-3 py-2 text-[12px] text-slate-200 hover:bg-[#11161d]">
            Reset
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void commitLearnings()} className="rounded-[6px] border border-[#2a3440] px-3 py-2 text-[12px] text-slate-200 hover:bg-[#11161d]">
              Save mappings only
            </button>
            <button type="button" onClick={() => void commitDataset()} className="rounded-[6px] border border-sky-700 bg-sky-950/40 px-3 py-2 text-[12px] text-sky-200 hover:bg-sky-950/60">
              Commit dataset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

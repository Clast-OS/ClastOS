/**
 * Zustand store for the ImportWizard feature.
 *
 * Owns the column-mapping grid state + measurement vocabulary cache so
 * the panel can stay 100% declarative. The store is the only place that
 * knows how to call the Layer 2/5 backend; components select slices via
 * Zustand selectors per the project rule (never bare useStore()).
 */
import { create } from 'zustand';
import {
  fetchInventory,
  fetchMeasurements,
  learnAlias,
  resolveColumns,
} from '../api';
import type {
  DatasetType,
  InventoryCounts,
  MappingRow,
  MeasurementOption,
  ResolvedColumn,
} from '../types';

export type WizardState =
  | 'idle'
  | 'resolving'
  | 'mapping'
  | 'committing'
  | 'committed'
  | 'error';

interface ImportWizardStore {
  state: WizardState;
  error: string | null;

  // Source file / header state
  fileName: string | null;
  datasetType: DatasetType;
  labVendor: string;
  sourceColumns: string[];
  sourceRows: Array<Record<string, unknown>>;

  // Mappings + vocabulary
  rows: MappingRow[];
  measurements: MeasurementOption[];
  measurementsLoaded: boolean;

  // Layer 5 inventory snapshot
  inventory: InventoryCounts | null;

  // Overlay visibility
  opened: boolean;

  // Validation + fingerprint
  validation: ValidationReport | null;
  fingerprintHit: { import_count: number; dataset_type?: string } | null;
  duplicateWarning: {
    fingerprint_id?: string;
    dataset_type?: string;
    import_count?: number;
    last_used?: string | null;
  } | null;
  wells: WellLite[];
  selectedWellId: string | null;

  // Actions
  open: () => void;
  close: () => void;
  reset: () => void;
  loadInventory: () => Promise<void>;
  loadMeasurements: () => Promise<void>;
  resolveHeader: (columns: string[]) => Promise<void>;
  setRowChoice: (sourceColumn: string, measurement: string | null) => void;
  approveRow: (sourceColumn: string) => void;
  toggleRejectRow: (sourceColumn: string) => void;
  approveAll: () => void;
  commitLearnings: () => Promise<void>;
  ingestCsv: (
    text: string,
    fileName?: string,
    datasetType?: DatasetType,
    labVendor?: string,
  ) => Promise<void>;
  commitDataset: (wellId?: string, force?: boolean) => Promise<void>;
  loadWells: () => Promise<void>;
  setSelectedWell: (wellId: string | null) => void;
  runValidation: () => Promise<void>;
  ingestXlsx: (
    file: File,
    datasetType?: DatasetType,
    labVendor?: string,
  ) => Promise<void>;
}

import { fetchBackend } from '../../../lib/fetchBackend';
import { fetchWells, type ValidationReport, type WellLite, lookupFingerprint, validateImport } from '../api';

const toMappingRows = (results: ResolvedColumn[]): MappingRow[] =>
  results.map((r) => ({
    ...r,
    user_choice: r.measurement,
    approved: r.confidence >= 0.95 && !!r.measurement,
  }));

export const useImportWizardStore = create<ImportWizardStore>((set, get) => ({
  state: 'idle',
  error: null,
  fileName: null,
  datasetType: 'rca',
  labVendor: '',
  sourceColumns: [],
  sourceRows: [],
  rows: [],
  measurements: [],
  measurementsLoaded: false,
  inventory: null,
  validation: null,
  fingerprintHit: null,
  duplicateWarning: null,
  wells: [],
  selectedWellId: null,
  opened: false,

  open: () => {
    set({ opened: true });
    void get().loadInventory();
    void get().loadMeasurements();
    void get().loadWells();
  },

  close: () => set({ opened: false }),

  reset: () =>
    set({
      state: 'idle',
      error: null,
      fileName: null,
      sourceColumns: [],
      sourceRows: [],
      rows: [],
      validation: null,
      fingerprintHit: null,
      duplicateWarning: null,
    }),

  loadInventory: async () => {
    try {
      const inventory = await fetchInventory();
      set({ inventory });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  loadMeasurements: async () => {
    if (get().measurementsLoaded) return;
    try {
      const measurements = await fetchMeasurements();
      set({ measurements, measurementsLoaded: true });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  loadWells: async () => {
    try {
      const wells = await fetchWells();
      set({ wells });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  setSelectedWell: (selectedWellId) => set({ selectedWellId }),

  resolveHeader: async (columns) => {
    set({ state: 'resolving', error: null, sourceColumns: columns });
    try {
      const { datasetType, labVendor } = get();
      const resolved = await resolveColumns({
        columns,
        dataset_type: datasetType,
        lab_vendor: labVendor || undefined,
      });
      set({
        state: 'mapping',
        rows: toMappingRows(resolved.results),
      });
      if (get().sourceRows.length > 0) {
        void get().runValidation();
      }
    } catch (err) {
      set({
        state: 'error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  setRowChoice: (sourceColumn, measurement) =>
    set((state) => ({
      rows: state.rows.map((r) =>
        r.source_column === sourceColumn
          ? { ...r, user_choice: measurement, approved: !!measurement, rejected: false }
          : r,
      ),
    })),

  approveRow: (sourceColumn) =>
    set((state) => ({
      rows: state.rows.map((r) =>
        r.source_column === sourceColumn ? { ...r, approved: true } : r,
      ),
    })),

  toggleRejectRow: (sourceColumn) =>
    set((state) => ({
      rows: state.rows.map((r) =>
        r.source_column === sourceColumn
          ? { ...r, rejected: !r.rejected, approved: false }
          : r,
      ),
    })),

  approveAll: () =>
    set((state) => ({
      rows: state.rows.map((r) => ({
        ...r,
        approved: true,
      })),
    })),

  commitLearnings: async () => {
    const { rows, datasetType, labVendor } = get();
    const touched = rows.filter(
      (r) => !!r.user_choice && r.user_choice !== r.measurement,
    );
    if (!touched.length) return;
    await Promise.all(
      touched.map((r) =>
        learnAlias({
          raw_name: r.source_column,
          measurement: r.user_choice!,
          dataset_type: datasetType,
          lab_vendor: labVendor || undefined,
          added_by: 'user',
        }),
      ),
    );
  },

  ingestCsv: async (text, fileName, datasetType, labVendor) => {
    const pickDelimiter = (sample: string): string => {
      const cands = [',', '\t', ';'];
      let best = ',';
      let bestScore = -1;
      for (const d of cands) {
        const score = sample.split(/\r?\n/).slice(0, 5).reduce((sum, line) => sum + line.split(d).length, 0);
        if (score > bestScore) {
          best = d;
          bestScore = score;
        }
      }
      return best;
    };
    const delimiter = pickDelimiter(text);
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      set({ state: 'error', error: 'Empty file.' });
      return;
    }
    const header = lines[0].split(delimiter).map((v) => v.trim());
    const body = lines.slice(1, 501).map((line) => {
      const cells = line.split(delimiter);
      const rec: Record<string, unknown> = {};
      header.forEach((col, idx) => {
        const raw = (cells[idx] ?? '').trim();
        const num = Number(raw);
        rec[col] = raw !== '' && Number.isFinite(num) ? num : raw;
      });
      return rec;
    });
    set({
      fileName: fileName ?? null,
      datasetType: datasetType ?? get().datasetType,
      labVendor: labVendor ?? get().labVendor,
      sourceRows: body,
      sourceColumns: header,
      duplicateWarning: null,
    });
    const hit = await lookupFingerprint(header);
    if (hit.hit && hit.stored_mapping?.length) {
      const mapped = hit.stored_mapping.map((m) => ({
        source_column: String(m.source_column ?? ''),
        measurement: (m.measurement as string | null | undefined) ?? null,
        pwls_guid: (m.pwls_guid as string | null | undefined) ?? null,
        canonical_unit: (m.canonical_unit as string | null | undefined) ?? null,
        confidence: Number(m.confidence ?? 1),
        resolved_via: String(m.resolved_via ?? 'exact:seed'),
        user_choice: (m.measurement as string | null | undefined) ?? null,
        approved: true,
      })) as MappingRow[];
      set({
        state: 'mapping',
        rows: mapped,
        fingerprintHit: {
          import_count: Number(hit.import_count ?? 0),
          dataset_type: hit.dataset_type,
        },
      });
      if (body.length > 0) {
        void get().runValidation();
      }
      return;
    }
    await get().resolveHeader(header);
  },

  ingestXlsx: async (file, datasetType, labVendor) => {
    const body = new FormData();
    body.append('file', file);
    const res = await fetchBackend('/import/parse-xlsx', {
      method: 'POST',
      body,
    });
    const parsed = (await res.json()) as {
      columns: string[];
      rows: Array<Record<string, unknown>>;
    };
    set({
      fileName: file.name,
      datasetType: datasetType ?? get().datasetType,
      labVendor: labVendor ?? get().labVendor,
      sourceRows: parsed.rows,
      sourceColumns: parsed.columns,
      duplicateWarning: null,
    });
    const hit = await lookupFingerprint(parsed.columns);
    if (hit.hit && hit.stored_mapping?.length) {
      const mapped = hit.stored_mapping.map((m) => ({
        source_column: String(m.source_column ?? ''),
        measurement: (m.measurement as string | null | undefined) ?? null,
        pwls_guid: (m.pwls_guid as string | null | undefined) ?? null,
        canonical_unit: (m.canonical_unit as string | null | undefined) ?? null,
        confidence: Number(m.confidence ?? 1),
        resolved_via: String(m.resolved_via ?? 'exact:seed'),
        user_choice: (m.measurement as string | null | undefined) ?? null,
        approved: true,
      })) as MappingRow[];
      set({
        state: 'mapping',
        rows: mapped,
        fingerprintHit: {
          import_count: Number(hit.import_count ?? 0),
          dataset_type: hit.dataset_type,
        },
      });
      if (parsed.rows.length > 0) {
        void get().runValidation();
      }
      return;
    }
    await get().resolveHeader(parsed.columns);
  },

  runValidation: async () => {
    const { datasetType, fileName, sourceColumns, sourceRows, rows, selectedWellId } = get();
    if (!sourceColumns.length || !sourceRows.length) return;
    const mapping = rows.map((r) => ({
      source_column: r.source_column,
      measurement: r && !r.rejected ? r.user_choice ?? r.measurement : null,
      pwls_guid: r.pwls_guid,
      canonical_unit: r.canonical_unit,
      source_unit: null,
      confidence: r.confidence,
      resolved_via: r.resolved_via,
    }));
    try {
      const validation = await validateImport({
        dataset_type: datasetType,
        file_name: fileName ?? 'import',
        well_id: selectedWellId ?? undefined,
        columns: sourceColumns,
        mapping,
        rows: sourceRows,
      });
      set({ validation });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  commitDataset: async (wellId, force = false) => {
    const { datasetType, fileName, sourceColumns, sourceRows, rows, labVendor, selectedWellId } = get();
    if (!sourceColumns.length || !rows.length) return;
    set({ state: 'committing', error: null, duplicateWarning: null });
    try {
      await get().commitLearnings();
      const mapping = rows.map((r) => ({
        source_column: r.source_column,
        measurement: r && !r.rejected ? r.user_choice ?? r.measurement : null,
        pwls_guid: r.pwls_guid,
        canonical_unit: r.canonical_unit,
        source_unit: null,
        confidence: r.confidence,
        resolved_via: r?.rejected ? 'rejected' : r?.resolved_via ?? 'unresolved',
      }));
      const res = await fetchBackend('/import/commit', {
        method: 'POST',
        body: JSON.stringify({
          dataset_type: datasetType,
          file_name: fileName ?? 'import',
          lab_vendor: labVendor || undefined,
          well_id: wellId ?? selectedWellId ?? undefined,
          columns: sourceColumns,
          mapping,
          rows: sourceRows,
          force,
        }),
      });
      const body = (await res.json()) as Record<string, unknown>;
      if (body && body.duplicate) {
        set({
          state: 'mapping',
          duplicateWarning: {
            fingerprint_id: body.fingerprint_id as string | undefined,
            dataset_type: body.dataset_type as string | undefined,
            import_count: body.import_count as number | undefined,
            last_used: body.last_used as string | null | undefined,
          },
        });
        return;
      }
      set({ state: 'committed' });
    } catch (err) {
      set({
        state: 'error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },
}));

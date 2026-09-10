import type { StateCreator } from 'zustand';
import { fetchBackend } from '../../../lib/fetchBackend';
import { lookupFingerprint } from '../api';
import { getStoredMappingRows } from './getStoredMappingRows';
import type { ImportWizardStore } from './importWizardStoreContract';

type Set = Parameters<StateCreator<ImportWizardStore>>[0];
type Get = Parameters<StateCreator<ImportWizardStore>>[1];

export const createIngestXlsxAction = (
  set: Set,
  get: Get,
): Pick<ImportWizardStore, 'ingestXlsx'> => ({
  ingestXlsx: async (file, datasetType, labVendor) => {
    const body = new FormData();
    body.append('file', file);
    const response = await fetchBackend('/import/parse-xlsx', {
      method: 'POST',
      body,
    });
    const parsed = (await response.json()) as {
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
      set({
        state: 'mapping',
        rows: getStoredMappingRows(hit.stored_mapping),
        fingerprintHit: {
          import_count: Number(hit.import_count ?? 0),
          dataset_type: hit.dataset_type,
        },
      });
      if (parsed.rows.length > 0) void get().runValidation();
      return;
    }
    await get().resolveHeader(parsed.columns);
  },
});

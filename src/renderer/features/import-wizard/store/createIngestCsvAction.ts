import type { StateCreator } from 'zustand';
import { lookupFingerprint } from '../api';
import { getStoredMappingRows } from './getStoredMappingRows';
import type { ImportWizardStore } from './importWizardStoreContract';
import { parseDelimitedPreview } from './parseDelimitedPreview';

type Set = Parameters<StateCreator<ImportWizardStore>>[0];
type Get = Parameters<StateCreator<ImportWizardStore>>[1];

export const createIngestCsvAction = (
  set: Set,
  get: Get,
): Pick<ImportWizardStore, 'ingestCsv'> => ({
  ingestCsv: async (text, fileName, datasetType, labVendor) => {
    const parsed = parseDelimitedPreview(text);
    if (!parsed) {
      set({ state: 'error', error: 'Empty file.' });
      return;
    }
    set({
      fileName: fileName ?? null,
      datasetType: datasetType ?? get().datasetType,
      labVendor: labVendor ?? get().labVendor,
      sourceRows: parsed.body,
      sourceColumns: parsed.header,
      duplicateWarning: null,
    });
    const hit = await lookupFingerprint(parsed.header);
    if (hit.hit && hit.stored_mapping?.length) {
      set({
        state: 'mapping',
        rows: getStoredMappingRows(hit.stored_mapping),
        fingerprintHit: {
          import_count: Number(hit.import_count ?? 0),
          dataset_type: hit.dataset_type,
        },
      });
      if (parsed.body.length > 0) void get().runValidation();
      return;
    }
    await get().resolveHeader(parsed.header);
  },
});

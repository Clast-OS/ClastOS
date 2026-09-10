import type { StateCreator } from 'zustand';
import { fetchBackend } from '../../../lib/fetchBackend';
import { buildImportMapping } from './buildImportMapping';
import { getErrorMessage } from './getErrorMessage';
import type { ImportWizardStore } from './importWizardStoreContract';

type Set = Parameters<StateCreator<ImportWizardStore>>[0];
type Get = Parameters<StateCreator<ImportWizardStore>>[1];

export const createCommitDatasetAction = (
  set: Set,
  get: Get,
): Pick<ImportWizardStore, 'commitDataset'> => ({
  commitDataset: async (wellId, force = false) => {
    const { datasetType, fileName, sourceColumns, sourceRows, rows, labVendor, selectedWellId } = get();
    if (!sourceColumns.length || !rows.length) return;
    set({ state: 'committing', error: null, duplicateWarning: null });
    try {
      await get().commitLearnings();
      const response = await fetchBackend('/import/commit', {
        method: 'POST',
        body: JSON.stringify({
          dataset_type: datasetType,
          file_name: fileName ?? 'import',
          lab_vendor: labVendor || undefined,
          well_id: wellId ?? selectedWellId ?? undefined,
          columns: sourceColumns,
          mapping: buildImportMapping(rows, 'mark_rejected'),
          rows: sourceRows,
          force,
        }),
      });
      const body = (await response.json()) as Record<string, unknown>;
      if (body.duplicate) {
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
    } catch (error) {
      set({ state: 'error', error: getErrorMessage(error) });
    }
  },
});

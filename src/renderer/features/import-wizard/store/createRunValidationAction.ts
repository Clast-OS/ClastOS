import type { StateCreator } from 'zustand';
import { validateImport } from '../api';
import { buildImportMapping } from './buildImportMapping';
import { getErrorMessage } from './getErrorMessage';
import type { ImportWizardStore } from './importWizardStoreContract';

type Set = Parameters<StateCreator<ImportWizardStore>>[0];
type Get = Parameters<StateCreator<ImportWizardStore>>[1];

export const createRunValidationAction = (
  set: Set,
  get: Get,
): Pick<ImportWizardStore, 'runValidation'> => ({
  runValidation: async () => {
    const { datasetType, fileName, sourceColumns, sourceRows, rows, selectedWellId } = get();
    if (!sourceColumns.length || !sourceRows.length) return;
    try {
      const validation = await validateImport({
        dataset_type: datasetType,
        file_name: fileName ?? 'import',
        well_id: selectedWellId ?? undefined,
        columns: sourceColumns,
        mapping: buildImportMapping(rows),
        rows: sourceRows,
      });
      set({ validation });
    } catch (error) {
      set({ error: getErrorMessage(error) });
    }
  },
});

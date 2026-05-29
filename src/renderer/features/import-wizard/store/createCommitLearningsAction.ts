import type { StateCreator } from 'zustand';
import { learnAlias } from '../api';
import type { ImportWizardStore } from './importWizardStoreContract';

type Set = Parameters<StateCreator<ImportWizardStore>>[0];
type Get = Parameters<StateCreator<ImportWizardStore>>[1];

export const createCommitLearningsAction = (
  _set: Set,
  get: Get,
): Pick<ImportWizardStore, 'commitLearnings'> => ({
  commitLearnings: async () => {
    const { rows, datasetType, labVendor } = get();
    const touched = rows.filter(
      (row) => !!row.user_choice && row.user_choice !== row.measurement,
    );
    if (!touched.length) return;
    await Promise.all(
      touched.map((row) =>
        learnAlias({
          raw_name: row.source_column,
          measurement: row.user_choice!,
          dataset_type: datasetType,
          lab_vendor: labVendor || undefined,
          added_by: 'user',
        }),
      ),
    );
  },
});

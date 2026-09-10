import type { StateCreator } from 'zustand';
import { createCommitDatasetAction } from './createCommitDatasetAction';
import { createCommitLearningsAction } from './createCommitLearningsAction';
import { createIngestCsvAction } from './createIngestCsvAction';
import { createIngestXlsxAction } from './createIngestXlsxAction';
import { createLifecycleActions } from './createLifecycleActions';
import { createMappingActions } from './createMappingActions';
import { createRunValidationAction } from './createRunValidationAction';
import { initialImportWizardStoreState } from './initialImportWizardStoreState';
import type { ImportWizardStore } from './importWizardStoreContract';

export const createImportWizardStoreState: StateCreator<
  ImportWizardStore,
  [],
  [],
  ImportWizardStore
> = (set, get) => ({
  ...initialImportWizardStoreState,
  ...createLifecycleActions(set, get),
  ...createMappingActions(set, get),
  ...createCommitLearningsAction(set, get),
  ...createIngestCsvAction(set, get),
  ...createIngestXlsxAction(set, get),
  ...createRunValidationAction(set, get),
  ...createCommitDatasetAction(set, get),
});

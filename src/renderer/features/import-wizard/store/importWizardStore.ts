import { create } from 'zustand';
import { createImportWizardStoreState } from './createImportWizardStoreState';
import type { ImportWizardStore } from './importWizardStoreContract';

export const useImportWizardStore = create<ImportWizardStore>()(
  createImportWizardStoreState,
);

import type { ImportWizardStore } from './importWizardStoreContract';

type Actions = Pick<
  ImportWizardStore,
  | 'open'
  | 'close'
  | 'reset'
  | 'loadInventory'
  | 'loadMeasurements'
  | 'resolveHeader'
  | 'setRowChoice'
  | 'approveRow'
  | 'toggleRejectRow'
  | 'approveAll'
  | 'commitLearnings'
  | 'ingestCsv'
  | 'commitDataset'
  | 'loadWells'
  | 'setSelectedWell'
  | 'runValidation'
  | 'ingestXlsx'
>;

export const initialImportWizardStoreState: Omit<
  ImportWizardStore,
  keyof Actions
> = {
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
};

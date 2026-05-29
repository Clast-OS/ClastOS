import type { ValidationReport, WellLite } from '../api';
import type {
  DatasetType,
  InventoryCounts,
  MappingRow,
  MeasurementOption,
} from '../types';
import type { WizardState } from './wizardState';

interface FingerprintHit {
  import_count: number;
  dataset_type?: string;
}

interface DuplicateWarning {
  fingerprint_id?: string;
  dataset_type?: string;
  import_count?: number;
  last_used?: string | null;
}

export interface ImportWizardStore {
  state: WizardState;
  error: string | null;
  fileName: string | null;
  datasetType: DatasetType;
  labVendor: string;
  sourceColumns: string[];
  sourceRows: Array<Record<string, unknown>>;
  rows: MappingRow[];
  measurements: MeasurementOption[];
  measurementsLoaded: boolean;
  inventory: InventoryCounts | null;
  opened: boolean;
  validation: ValidationReport | null;
  fingerprintHit: FingerprintHit | null;
  duplicateWarning: DuplicateWarning | null;
  wells: WellLite[];
  selectedWellId: string | null;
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

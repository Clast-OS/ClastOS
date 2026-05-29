import type { StateCreator } from 'zustand';
import { resolveColumns } from '../api';
import { getErrorMessage } from './getErrorMessage';
import type { ImportWizardStore } from './importWizardStoreContract';
import { toMappingRows } from './toMappingRows';

type Set = Parameters<StateCreator<ImportWizardStore>>[0];
type Get = Parameters<StateCreator<ImportWizardStore>>[1];

export const createMappingActions = (
  set: Set,
  get: Get,
): Pick<
  ImportWizardStore,
  'resolveHeader' | 'setRowChoice' | 'approveRow' | 'toggleRejectRow' | 'approveAll'
> => ({
  resolveHeader: async (columns) => {
    set({ state: 'resolving', error: null, sourceColumns: columns });
    try {
      const { datasetType, labVendor } = get();
      const resolved = await resolveColumns({
        columns,
        dataset_type: datasetType,
        lab_vendor: labVendor || undefined,
      });
      set({ state: 'mapping', rows: toMappingRows(resolved.results) });
      if (get().sourceRows.length > 0) void get().runValidation();
    } catch (error) {
      set({ state: 'error', error: getErrorMessage(error) });
    }
  },
  setRowChoice: (sourceColumn, measurement) =>
    set((state) => ({
      rows: state.rows.map((row) =>
        row.source_column === sourceColumn
          ? { ...row, user_choice: measurement, approved: !!measurement, rejected: false }
          : row,
      ),
    })),
  approveRow: (sourceColumn) =>
    set((state) => ({
      rows: state.rows.map((row) =>
        row.source_column === sourceColumn ? { ...row, approved: true } : row,
      ),
    })),
  toggleRejectRow: (sourceColumn) =>
    set((state) => ({
      rows: state.rows.map((row) =>
        row.source_column === sourceColumn
          ? { ...row, rejected: !row.rejected, approved: false }
          : row,
      ),
    })),
  approveAll: () =>
    set((state) => ({
      rows: state.rows.map((row) => ({ ...row, approved: true })),
    })),
});

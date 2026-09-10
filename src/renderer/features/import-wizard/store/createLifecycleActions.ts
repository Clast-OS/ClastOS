import type { StateCreator } from 'zustand';
import { fetchInventory, fetchMeasurements, fetchWells } from '../api';
import { getErrorMessage } from './getErrorMessage';
import type { ImportWizardStore } from './importWizardStoreContract';

type Set = Parameters<StateCreator<ImportWizardStore>>[0];
type Get = Parameters<StateCreator<ImportWizardStore>>[1];

export const createLifecycleActions = (
  set: Set,
  get: Get,
): Pick<
  ImportWizardStore,
  | 'open'
  | 'close'
  | 'reset'
  | 'loadInventory'
  | 'loadMeasurements'
  | 'loadWells'
  | 'setSelectedWell'
> => ({
  open: () => {
    set({ opened: true });
    void get().loadInventory();
    void get().loadMeasurements();
    void get().loadWells();
  },
  close: () => set({ opened: false }),
  reset: () =>
    set({
      state: 'idle',
      error: null,
      fileName: null,
      sourceColumns: [],
      sourceRows: [],
      rows: [],
      validation: null,
      fingerprintHit: null,
      duplicateWarning: null,
    }),
  loadInventory: async () => {
    try {
      set({ inventory: await fetchInventory() });
    } catch (error) {
      set({ error: getErrorMessage(error) });
    }
  },
  loadMeasurements: async () => {
    if (get().measurementsLoaded) return;
    try {
      set({ measurements: await fetchMeasurements(), measurementsLoaded: true });
    } catch (error) {
      set({ error: getErrorMessage(error) });
    }
  },
  loadWells: async () => {
    try {
      set({ wells: await fetchWells() });
    } catch (error) {
      set({ error: getErrorMessage(error) });
    }
  },
  setSelectedWell: (selectedWellId) => set({ selectedWellId }),
});

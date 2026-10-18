import type { StateCreator } from 'zustand';
import { lookupFingerprint } from '../api';
import { getStoredMappingRows } from './getStoredMappingRows';
import type { ImportWizardStore } from './importWizardStoreContract';
import { parseDelimitedPreview } from './parseDelimitedPreview';
import { setPendingCapillaryUpload } from '../../capillary-pressure/uploadBridge';

function isCapillaryText(text: string, header: string[]): boolean {
  const hay = (text + ' ' + header.join(' ')).toLowerCase();
  const keywords = ['rpm', 'produced vol', 'mercury', 'intrusion', 'porous plate', 'pore throat', 'capillary', 'pc (psi)', 'sw (fraction)', 'centrifuge', 'entry pressure', 'pc corrected', 'snw (fraction)'];
  let score = 0;
  for (const k of keywords) if (hay.includes(k)) score++;
  return score >= 2;
}

function textToBase64(text: string): string {
  // handle utf-8
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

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
    // Smart routing: capillary pressure files go to the Capillary Pressure tool
    if (isCapillaryText(text, parsed.header)) {
      const nonce = Math.random().toString(36).slice(2);
      setPendingCapillaryUpload({ name: fileName ?? 'capillary.csv', contentB64: textToBase64(text), nonce });
      set({ opened: false });
      try {
        const { useWorkspaceStore } = await import('../../../stores/workspaceStore');
        useWorkspaceStore.getState().openPlotInWorkspace('capillary_pressure', { config: { pendingNonce: nonce } });
      } catch {
        // ignore
      }
      set({ state: 'idle', error: null, fileName: null, sourceColumns: [], sourceRows: [], rows: [], validation: null, fingerprintHit: null, duplicateWarning: null });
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

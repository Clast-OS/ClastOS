import { create } from 'zustand';
import type { FileAnalysis, DuplicateWellInfo } from '../types';

export type LoadingState = 'IDLE' | 'RECEIVED' | 'ANALYZED' | 'CONFIRMED' | 'COMMITTED' | 'INDEXED';

export interface FileLoadStatus {
    id: string;
    name: string;
    size: number;
    status: 'reading' | 'analyzing' | 'ready' | 'committing' | 'completed' | 'failed';
    error?: string;
    vaultPath?: string;
    analysis?: FileAnalysis;
    duplicateWell?: DuplicateWellInfo;
    rawContent?: string;
}

interface LoadingStore {
  state: LoadingState;
  files: FileLoadStatus[];
  jobId: string | null;
  progress: number;
  steps: string[];
  formationColumn: string | null;
  depthColumn: string | null;
  formationTopsWellId: string | null;
  dataStartRow: number;
  detectedDepthUnit: string | null;

  setFiles: (files: FileLoadStatus[]) => void;
  updateFile: (id: string, updates: Partial<FileLoadStatus>) => void;
  setState: (state: LoadingState) => void;
  setJobId: (id: string | null) => void;
  setProgress: (p: number) => void;
  addStep: (step: string) => void;
  setFormationColumn: (col: string | null) => void;
  setDepthColumn: (col: string | null) => void;
  setFormationTopsWellId: (id: string | null) => void;
  setDataStartRow: (row: number) => void;
  setDetectedDepthUnit: (unit: string | null) => void;
  reset: () => void;
}

export const useLoadingStore = create<LoadingStore>((set) => ({
  state: 'IDLE',
  files: [],
  jobId: null,
  progress: 0,
  steps: [],
  formationColumn: null,
  depthColumn: null,
  formationTopsWellId: null,
  dataStartRow: 2,
  detectedDepthUnit: null,

  setFiles: (files) => set({ files }),
  updateFile: (id, updates) => set((state) => ({
    files: state.files.map((f) => f.id === id ? { ...f, ...updates } : f)
  })),
  setState: (state) => set({ state }),
  setJobId: (id) => set({ jobId: id }),
  setProgress: (p) => set({ progress: p }),
  addStep: (step) => set((state) => ({ steps: [...state.steps, step] })),
  setFormationColumn: (col) => set({ formationColumn: col }),
  setDepthColumn: (col) => set({ depthColumn: col }),
  setFormationTopsWellId: (id) => set({ formationTopsWellId: id }),
  setDataStartRow: (row) => set({ dataStartRow: row }),
  setDetectedDepthUnit: (unit) => set({ detectedDepthUnit: unit }),
  reset: () => set({ state: 'IDLE', files: [], jobId: null, progress: 0, steps: [], formationColumn: null, depthColumn: null, formationTopsWellId: null, dataStartRow: 2, detectedDepthUnit: null })
}));

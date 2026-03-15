import { create } from 'zustand';

export type LoadingState = 'IDLE' | 'RECEIVED' | 'ANALYZED' | 'CONFIRMED' | 'COMMITTED' | 'INDEXED';

export interface FileLoadStatus {
    id: string;
    name: string;
    size: number;
    status: 'reading' | 'analyzing' | 'ready' | 'committing' | 'completed' | 'failed';
    error?: string;
    vaultPath?: string;
    analysis?: any;
    duplicateWell?: any;
}

interface LoadingStore {
    state: LoadingState;
    files: FileLoadStatus[];
    jobId: string | null;
    progress: number;
    steps: string[];

    setFiles: (files: FileLoadStatus[]) => void;
    updateFile: (id: string, updates: Partial<FileLoadStatus>) => void;
    setState: (state: LoadingState) => void;
    setJobId: (id: string | null) => void;
    setProgress: (p: number) => void;
    addStep: (step: string) => void;
    reset: () => void;
}

export const useLoadingStore = create<LoadingStore>((set) => ({
    state: 'IDLE',
    files: [],
    jobId: null,
    progress: 0,
    steps: [],

    setFiles: (files) => set({ files }),
    updateFile: (id, updates) => set((state) => ({
        files: state.files.map((f) => f.id === id ? { ...f, ...updates } : f)
    })),
    setState: (state) => set({ state }),
    setJobId: (id) => set({ jobId: id }),
    setProgress: (p) => set({ progress: p }),
    addStep: (step) => set((state) => ({ steps: [...state.steps, step] })),
    reset: () => set({ state: 'IDLE', files: [], jobId: null, progress: 0, steps: [] })
}));

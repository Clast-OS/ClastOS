import { create } from 'zustand';

export type AppView = 'home' | 'wellCanvas' | 'analysis' | 'workflow' | 'settings';

interface AppState {
    currentView: AppView;
    backendPort: number | null;
    cursorDepth: number | null;
    setCurrentView: (view: AppView) => void;
    setCursorDepth: (depth: number | null) => void;
    refreshBackendPort: () => Promise<number>;
}

export const useAppStore = create<AppState>((set) => ({
    currentView: 'home',
    backendPort: null,
    cursorDepth: null,
    setCurrentView: (view) => set({ currentView: view }),
    setCursorDepth: (depth) => set({ cursorDepth: depth }),
    refreshBackendPort: async () => {
        const port = await window.electronAPI.getBackendPort();
        const resolvedPort = port && port > 0 ? port : 8000;
        set({ backendPort: resolvedPort });
        return resolvedPort;
    },
}));

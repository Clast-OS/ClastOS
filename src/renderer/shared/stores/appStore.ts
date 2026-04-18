import { create } from 'zustand';
import type { CanvasTheme } from '../../features/crossplot/types';

export type AppView = 'home' | 'wellCanvas' | 'analysis' | 'workflow' | 'settings';

interface AppState {
    currentView: AppView;
    backendPort: number | null;
    agentPanelOpen: boolean;
    cursorDepth: number | null;
    activeThemeId: string;
    activeTheme: CanvasTheme;
    selectedDepths: string[]; // Stores "wellId|depth"
    selectedWellId: string | null;
    selectionSource: 'crossplot' | 'canvas' | 'agent' | null;
    selectionColor: string;
    setCurrentView: (view: AppView) => void;
    setAgentPanelOpen: (open: boolean) => void;
    toggleAgentPanelOpen: () => void;
    setCursorDepth: (depth: number | null) => void;
    refreshBackendPort: () => Promise<number>;
    setTheme: (themeId: string) => void;
    setSelection: (ids: string[], wellId: string | null, source: 'crossplot' | 'canvas' | 'agent' | null) => void;
    clearSelection: () => void;
}

export const useAppStore = create<AppState>((set) => ({
    currentView: 'home',
    backendPort: null,
    agentPanelOpen: false,
    cursorDepth: null,
    activeThemeId: 'dark',
    activeTheme: {} as CanvasTheme, // Will be bound to real theme later
    selectedDepths: [],
    selectedWellId: null,
    selectionSource: null,
    selectionColor: '#8B5CF6',
    setCurrentView: (view) => set({ currentView: view }),
    setAgentPanelOpen: (open) => set({ agentPanelOpen: open }),
    toggleAgentPanelOpen: () => set((state) => ({ agentPanelOpen: !state.agentPanelOpen })),
    setCursorDepth: (depth) => set({ cursorDepth: depth }),
    setTheme: (themeId) => set({ activeThemeId: themeId }),
    setSelection: (depths, wellId, source) => set({ selectedDepths: depths, selectedWellId: wellId, selectionSource: source }),
    clearSelection: () => set({ selectedDepths: [], selectedWellId: null, selectionSource: null }),
    refreshBackendPort: async () => {
        const port = await window.electronAPI.getBackendPort();
        const resolvedPort = port && port > 0 ? port : 8000;
        set({ backendPort: resolvedPort });
        return resolvedPort;
    },
}));

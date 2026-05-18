import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CanvasTheme } from '../../features/crossplot/types';
import { electronStorage } from '../../lib/electronStorage';

export type AppView = 'home' | 'wellCanvas' | 'analysis' | 'workflow' | 'settings';

interface AppState {
    currentView: AppView;
    backendPort: number | null;
    agentPanelOpen: boolean;
    agentThreadId: string | null;
    agentThreadTitle: string;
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
    setAgentThread: (threadId: string, title?: string) => void;
    clearAgentThread: () => void;
    setCursorDepth: (depth: number | null) => void;
    refreshBackendPort: () => Promise<number>;
    setTheme: (themeId: string) => void;
    setSelection: (ids: string[], wellId: string | null, source: 'crossplot' | 'canvas' | 'agent' | null) => void;
    clearSelection: () => void;
}

export const useAppStore = create<AppState>()(
    persist(
        (set) => ({
            currentView: 'home',
            backendPort: null,
            agentPanelOpen: false,
            agentThreadId: null,
            agentThreadTitle: '',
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
            setAgentThread: (threadId, title = '') => set({ agentThreadId: threadId, agentThreadTitle: title }),
            clearAgentThread: () => set({ agentThreadId: null, agentThreadTitle: '' }),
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
        }),
        {
            name: 'clastos-app-v1',
            storage: createJSONStorage(() => electronStorage),
            partialize: (state) => ({
                agentPanelOpen: state.agentPanelOpen,
                agentThreadId: state.agentThreadId,
                agentThreadTitle: state.agentThreadTitle,
            }),
        },
    ),
);

import { create } from 'zustand';
import type { CanvasTheme } from '../features/crossplot/types';

export type AppView = 'home' | 'wellCanvas' | 'analysis' | 'workflow' | 'settings';

interface AppState {
    currentView: AppView;
    backendPort: number | null;
    cursorDepth: number | null;
    activeThemeId: string;
    activeTheme: CanvasTheme;
    selectedDepths: string[]; // Stores "wellId|depth"
    selectedWellId: string | null;
    selectionSource: 'crossplot' | 'canvas' | 'agent' | null;
    selectionColor: string;
    isDragging: boolean;
    setCurrentView: (view: AppView) => void;
    setCursorDepth: (depth: number | null) => void;
    refreshBackendPort: () => Promise<number>;
    setTheme: (themeId: string) => void;
    setSelection: (ids: string[], wellId: string | null, source: 'crossplot' | 'canvas' | 'agent' | null) => void;
    clearSelection: () => void;
    setIsDragging: (v: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
    currentView: 'home',
    backendPort: null,
    cursorDepth: null,
    activeThemeId: 'dark',
    activeTheme: {} as CanvasTheme, // Will be bound to real theme later
    selectedDepths: [],
    selectedWellId: null,
    selectionSource: null,
    selectionColor: '#8B5CF6',
    isDragging: false,
    setCurrentView: (view) => set({ currentView: view }),
    setCursorDepth: (depth) => set({ cursorDepth: depth }),
    setTheme: (themeId) => set({ activeThemeId: themeId }),
    setSelection: (depths, wellId, source) => set({ selectedDepths: depths, selectedWellId: wellId, selectionSource: source }),
    clearSelection: () => set({ selectedDepths: [], selectedWellId: null, selectionSource: null }),
    setIsDragging: (v) => set({ isDragging: v }),
    refreshBackendPort: async () => {
        const port = await window.electronAPI.getBackendPort();
        const resolvedPort = port && port > 0 ? port : 8000;
        set({ backendPort: resolvedPort });
        return resolvedPort;
    },
}));

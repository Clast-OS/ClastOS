import { create } from 'zustand';
import { fetchBackendJson } from '../../lib/backendClient';
import type { Well } from '../../features/project-browser/types';

interface Project {
    project_id: string;
    project_name: string;
    location: string;
    coordinate_system: string;
    unit_system: 'ft' | 'm';
}

interface ProjectState {
    activeProject: Project | null;
    currentProject: Project | null;
    currentProjectPath: string | null;
    isProjectOpen: boolean;
    setActiveProject: (project: Project | null) => void;
    isLoading: boolean;
    setIsLoading: (loading: boolean) => void;

    // Data State
    wells: Well[];
    setWells: (wells: Well[]) => void;
    refreshWells: () => Promise<void>;
    refreshProjectBrowser: () => Promise<void>;

    // UI Shell State
    activeTool: 'select' | 'zoom' | 'pan' | 'export';
    setActiveTool: (tool: 'select' | 'zoom' | 'pan' | 'export') => void;
    sidePanelOpen: boolean;
    setSidePanelOpen: (open: boolean) => void;
    activeSideTab: 'wells' | 'curves' | 'workflows' | 'audit' | 'plugins';
    setActiveSideTab: (tab: 'wells' | 'curves' | 'workflows' | 'audit' | 'plugins') => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
    activeProject: null,
    currentProject: null,
    currentProjectPath: null,
    isProjectOpen: false,
    setActiveProject: (project) => set({
        activeProject: project,
        currentProject: project,
        currentProjectPath: project?.location || null,
        isProjectOpen: !!project
    }),
    isLoading: false,
    setIsLoading: (loading) => set({ isLoading: loading }),

    wells: [],
    setWells: (wells) => set({ wells }),
    refreshWells: async () => {
        await get().refreshProjectBrowser();
    },
    refreshProjectBrowser: async () => {
        try {
            const data = await fetchBackendJson<{ wells?: Well[] }>('/projects/wells');
            set({ wells: data.wells || [] });
            window.dispatchEvent(new Event('clastos:well-loaded'));
        } catch (err) {
            set({ wells: [] });
        }
    },

    activeTool: 'select',
    setActiveTool: (tool) => set({ activeTool: tool }),
    sidePanelOpen: false,
    setSidePanelOpen: (open) => set({ sidePanelOpen: open }),
    activeSideTab: 'wells',
    setActiveSideTab: (tab) => set({ activeSideTab: tab }),
}));

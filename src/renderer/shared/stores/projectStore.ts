import { create } from 'zustand';
import { fetchBackendJson } from '../../lib/backendClient';
import { BackendRequestError } from '../../lib/backendErrors';
import type { SavedModelSummary } from '../../features/workflow/editor/modelLibrary';
import type { SavedWorkflow, Well } from '../../features/project-browser/types';

interface Project {
    project_id: string;
    project_name: string;
    location: string;
    coordinate_system: string;
    unit_system: 'ft' | 'm';
}

interface ProjectRefreshOptions {
    invalidateCanvas?: boolean;
}

interface ProjectState {
    activeProject: Project | null;
    currentProject: Project | null;
    currentProjectPath: string | null;
    isProjectOpen: boolean;
    isRestoringProject: boolean;
    setActiveProject: (project: Project | null) => void;
    restoreProjectFromPath: (path: string) => Promise<boolean>;
    isLoading: boolean;
    setIsLoading: (loading: boolean) => void;

    // Data State
    wells: Well[];
    workflows: SavedWorkflow[];
    savedModels: SavedModelSummary[];
    setWells: (wells: Well[]) => void;
    refreshWells: () => Promise<void>;
    refreshProjectBrowser: (options?: ProjectRefreshOptions) => Promise<void>;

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
    isRestoringProject: false,
    setActiveProject: (project) => set({
        activeProject: project,
        currentProject: project,
        currentProjectPath: project?.location || null,
        isProjectOpen: !!project
    }),
    restoreProjectFromPath: async (path) => {
        set({ isRestoringProject: true });
        try {
            const data = await fetchBackendJson<{
                project: {
                    project_id?: string;
                    name: string;
                    coordinate_system: string;
                    unit_system: 'ft' | 'm';
                };
            }>('/projects/open', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project_path: path }),
            });
            get().setActiveProject({
                project_id: data.project.project_id || 'unknown',
                project_name: data.project.name,
                location: path,
                coordinate_system: data.project.coordinate_system,
                unit_system: data.project.unit_system,
            });
            await get().refreshProjectBrowser();
            return true;
        } catch (error) {
            if (
                error instanceof BackendRequestError &&
                (error.status === 404 || error.status === 422)
            ) {
                await window.electronAPI.storeDelete('currentProjectPath');
            }
            return false;
        } finally {
            set({ isRestoringProject: false });
        }
    },
    isLoading: false,
    setIsLoading: (loading) => set({ isLoading: loading }),

    wells: [],
    workflows: [],
    savedModels: [],
    setWells: (wells) => set({ wells }),
    refreshWells: async () => {
        await get().refreshProjectBrowser();
    },
    refreshProjectBrowser: async (options) => {
        try {
            const data = await fetchBackendJson<{
                wells?: Well[];
                workflows?: SavedWorkflow[];
                project_id?: string | null;
            }>('/projects/wells');
            const savedModels = await fetchBackendJson<SavedModelSummary[]>('/workflow/models').catch(() => [] as SavedModelSummary[]);
            set((state) => {
                const baseProject = state.activeProject ?? state.currentProject;
                const shouldSyncProjectId = Boolean(data.project_id) && (!baseProject || baseProject.project_id !== data.project_id);
                const nextProject = shouldSyncProjectId
                    ? {
                        project_id: data.project_id as string,
                        project_name: baseProject?.project_name ?? 'Open Project',
                        location: baseProject?.location ?? state.currentProjectPath ?? '',
                        coordinate_system: baseProject?.coordinate_system ?? 'EPSG:4326',
                        unit_system: baseProject?.unit_system ?? 'm',
                    }
                    : null;
                return {
                    wells: data.wells || [],
                    workflows: data.workflows || [],
                    savedModels,
                    activeProject: nextProject ?? state.activeProject,
                    currentProject: nextProject ?? state.currentProject,
                    isProjectOpen: nextProject ? true : state.isProjectOpen,
                };
            });
            window.dispatchEvent(new Event('clastos:project-browser-refreshed'));
            if (options?.invalidateCanvas !== false) {
                window.dispatchEvent(new Event('clastos:well-loaded'));
            }
        } catch (err) {
            set({ wells: [], workflows: [], savedModels: [] });
        }
    },

    activeTool: 'select',
    setActiveTool: (tool) => set({ activeTool: tool }),
    sidePanelOpen: false,
    setSidePanelOpen: (open) => set({ sidePanelOpen: open }),
    activeSideTab: 'wells',
    setActiveSideTab: (tab) => set({ activeSideTab: tab }),
}));

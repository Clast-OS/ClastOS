import { useState, useCallback } from 'react';
import { useProjectStore } from '../shared/stores/projectStore';

interface RecentProject {
    name: string;
    path: string;
    well_count?: number;
    unit_system?: 'ft' | 'm';
}

export function useProjectOpener(onProjectCreated: () => void) {
    const setActiveProject = useProjectStore((s) => s.setActiveProject);
    const [openingProjectPath, setOpeningProjectPath] = useState<string | null>(null);

    const doOpenProject = useCallback(async (path: string, forceOpen = false) => {
        const port = await window.electronAPI.getBackendPort();
        const res = await fetch(`http://127.0.0.1:${port}/projects/open`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_path: path, force_open: forceOpen })
        });
        if (res.ok) {
            const data = await res.json();
            setActiveProject({
                project_id: data.project.project_id || 'unknown',
                project_name: data.project.name,
                location: path,
                coordinate_system: data.project.coordinate_system,
                unit_system: data.project.unit_system as 'ft' | 'm'
            });
            await window.electronAPI.storeSet('currentProjectPath', path);
            useProjectStore.getState().refreshProjectBrowser();
            const recent = await window.electronAPI.storeGet('recentProjects') || [];
            const current: RecentProject = {
                name: data.project.name,
                path,
                unit_system: data.project.unit_system as 'ft' | 'm',
            };
            const updated = [
                current,
                ...recent.filter((p: { path?: string }) => p?.path && p.path !== path),
            ].slice(0, 10);
            await window.electronAPI.storeSet('recentProjects', updated);
            onProjectCreated();
            return;
        }
        const error = await res.json();
        const detail: string = error.detail ?? '';
        const isRecoverable =
            detail.includes('WAL recovery failed') ||
            detail.includes('locked by another process') ||
            detail.includes('Could not set lock');
        if (isRecoverable && !forceOpen) {
            const confirmed = window.confirm(
                'This project could not be opened — it may not have closed cleanly ' +
                'or is locked by a previous session.\n\n' +
                'Any unsaved changes from the last session may be lost.\n\n' +
                'Attempt recovery and open the project anyway?'
            );
            if (confirmed) {
                await doOpenProject(path, true);
                return;
            }
        } else {
            alert(`Failed to open project: ${detail}`);
        }
    }, [setActiveProject, onProjectCreated]);

    const handleOpenProject = useCallback(async (path: string) => {
        if (openingProjectPath || typeof path !== 'string' || path.trim().length === 0) return;
        try {
            setOpeningProjectPath(path);
            await doOpenProject(path);
        } catch (err) {
            console.error('Open project error:', err);
        } finally {
            setOpeningProjectPath(null);
        }
    }, [openingProjectPath, doOpenProject]);

    const handleBrowseOpen = useCallback(async () => {
        const path = await window.electronAPI.openFolder();
        if (path) handleOpenProject(path);
    }, [handleOpenProject]);

    return { openingProjectPath, handleOpenProject, handleBrowseOpen };
}

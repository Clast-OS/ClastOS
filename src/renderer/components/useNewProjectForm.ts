import { useState, useCallback } from 'react';
import { useProjectStore } from '../shared/stores/projectStore';

interface Project {
    project_id: string;
    project_name: string;
    location: string;
    coordinate_system: string;
    unit_system: 'ft' | 'm';
}

interface User {
    user_id: string;
}

export function useNewProjectForm(
    user: User | null,
    setActiveProject: (project: Project) => void,
    setIsLoading: (loading: boolean) => void,
    onSuccess: () => void,
) {
    const [name, setName] = useState('');
    const [location, setLocation] = useState('');
    const [coordSystem, setCoordSystem] = useState('EPSG:4326');
    const [unitSystem, setUnitSystem] = useState<'ft' | 'm'>('ft');
    const [error, setError] = useState('');

    const handleBrowse = useCallback(async () => {
        const path = await (window as any).electronAPI.openFolder();
        if (path) setLocation(path);
    }, []);

    const handleCreate = useCallback(async () => {
        if (!name || !location || !coordSystem) { setError('All fields are required'); return; }
        if (!/^[a-zA-Z0-9-_]+$/.test(name)) { setError('Project name can only contain letters, numbers, hyphens and underscores'); return; }
        try {
            setIsLoading(true);
            setError('');
            const port = await (window as any).electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/projects/create`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, location: `${location}/${name}`, coordinate_system: coordSystem, unit_system: unitSystem, user_id: user?.user_id })
            });
            if (res.ok) {
                const data = await res.json();
                const metaRes = await fetch(`http://127.0.0.1:${port}/projects/metadata?path=${encodeURIComponent(`${location}/${name}`)}`);
                if (metaRes.ok) {
                    const meta = await metaRes.json();
                    const recent = await window.electronAPI.storeGet('recentProjects') || [];
                    const updated = [meta, ...recent.filter((p: { path: string }) => p.path !== meta.path)].slice(0, 5);
                    await window.electronAPI.storeSet('recentProjects', updated);
                }
                setActiveProject({ project_id: data.project_id, project_name: name, location: `${location}/${name}`, coordinate_system: coordSystem, unit_system: unitSystem });
                await window.electronAPI.storeSet('currentProjectPath', `${location}/${name}`);
                useProjectStore.getState().refreshProjectBrowser();
                onSuccess();
            } else {
                const err = await res.json();
                setError(err.detail || 'Error creating project');
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setIsLoading(false);
        }
    }, [name, location, coordSystem, unitSystem, user, setActiveProject, setIsLoading, onSuccess]);

    return { name, location, coordSystem, unitSystem, error, setName, setLocation, setCoordSystem, setUnitSystem, setError, handleBrowse, handleCreate };
}

import { useState, useEffect, useCallback } from 'react';
import { useLoadingStore } from '../features/loading/store/loadingStore';

/**
 * Hook for file drag and drop handling
 */
export const useFileDragDrop = (currentProject: any) => {
    const [isDragging, setIsDragging] = useState(false);
    const setFiles = useLoadingStore((s) => s.setFiles);
    const updateFile = useLoadingStore((s) => s.updateFile);
    const setState = useLoadingStore((s) => s.setState);
    const reset = useLoadingStore((s) => s.reset);

    const handleDragOver = useCallback((e: React.DragEvent) => {
        // Only show file-drop UI for real file drags, not in-app curve drags
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        if (currentProject) setIsDragging(true);
    }, [currentProject]);

    const handleDragLeave = useCallback(() => setIsDragging(false), []);

    const handleDrop = useCallback(async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        // Ignore in-app curve/well/dataset drags — only process file drops
        if (!currentProject || !e.dataTransfer.types.includes('Files')) return;

        const droppedFiles = Array.from(e.dataTransfer.files);
        if (droppedFiles.length === 0) return;

        reset();
        setState('RECEIVED');

        const initialFiles = await Promise.all(
            droppedFiles.map(async (f) => {
                let rawContent: string | undefined;
                if (f.name.toLowerCase().endsWith('.csv')) {
                    rawContent = await f.text();
                }
                return {
                    id: Math.random().toString(36).substring(7),
                    name: f.name,
                    size: f.size,
                    status: 'reading' as const,
                    rawContent,
                };
            })
        );
        setFiles(initialFiles);

        const port = await window.electronAPI.getBackendPort();

        for (const file of droppedFiles) {
            const fileId = initialFiles[droppedFiles.indexOf(file)].id;
            try {
                const filePath = await window.electronAPI.getFilePath(file);
                const vaultRes = await fetch(`http://127.0.0.1:${port}/vault/store`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        project_path: currentProject.location,
                        source_file_path: filePath,
                        well_id: null,
                    }),
                });

                if (!vaultRes.ok) throw new Error('Vault storage failed');
                const vaultData = await vaultRes.json();

                updateFile(fileId, {
                    status: 'reading',
                    vaultPath: vaultData.file_path,
                });
            } catch (err: any) {
                updateFile(fileId, { status: 'failed', error: err.message });
            }
        }

        setState('CONFIRMED');
    }, [currentProject, reset, setState, setFiles, updateFile]);

    return { isDragging, handleDragOver, handleDragLeave, handleDrop };
};

/**
 * Hook for projects home path setup
 */
export const useProjectsHomeSetup = () => {
    const [showHomeSetup, setShowHomeSetup] = useState(false);

    useEffect(() => {
        const checkHomePath = async () => {
            const homePath = await window.electronAPI.storeGet('projectsHomePath');
            if (!homePath) setShowHomeSetup(true);
        };
        checkHomePath();
    }, []);

    const handleHomeSetupComplete = async (path: string) => {
        await window.electronAPI.storeSet('projectsHomePath', path);
        setShowHomeSetup(false);
    };

    return { showHomeSetup, handleHomeSetupComplete };
};

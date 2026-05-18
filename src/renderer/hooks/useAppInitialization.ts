import { useCallback, useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../stores/canvasStore';
import { useProjectStore } from '../shared/stores/projectStore';
import { useFileDragDrop, useProjectsHomeSetup } from './useFileDragDrop';
import { useBackendAuth } from './useBackendAuth';

export function useAppInitialization() {
    const { backendStatus } = useBackendAuth();
    const currentProject = useProjectStore((s) => s.currentProject);
    const currentProjectPath = useProjectStore((s) => s.currentProjectPath);
    const isRestoringProject = useProjectStore((s) => s.isRestoringProject);
    const restoreProjectFromPath = useProjectStore((s) => s.restoreProjectFromPath);
    const { canvases, resetCanvasState, loadCanvasesFromDB } = useCanvasStore(
        useShallow((s) => ({
            canvases: s.canvases,
            resetCanvasState: s.resetCanvasState,
            loadCanvasesFromDB: s.loadCanvasesFromDB,
        })),
    );
    const { showHomeSetup, handleHomeSetupComplete } = useProjectsHomeSetup();
    const { isDragging, handleDragOver, handleDragLeave, handleDrop } = useFileDragDrop(currentProject);
    const [projectRestoreChecked, setProjectRestoreChecked] = useState(false);
    const [canvasRestoreChecked, setCanvasRestoreChecked] = useState(false);
    const hasAttemptedRestoreRef = useRef(false);
    const hydratedProjectPathRef = useRef<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const restore = async () => {
            if (hasAttemptedRestoreRef.current) {
                setProjectRestoreChecked(true);
                return;
            }
            hasAttemptedRestoreRef.current = true;
            if (currentProject) {
                setProjectRestoreChecked(true);
                return;
            }
            const path = await window.electronAPI.storeGet('currentProjectPath');
            if (typeof path === 'string' && path) {
                await restoreProjectFromPath(path);
            }
            if (!cancelled) setProjectRestoreChecked(true);
        };
        restore();
        return () => {
            cancelled = true;
        };
    }, [currentProject, restoreProjectFromPath]);

    useEffect(() => {
        if (!projectRestoreChecked) {
            setCanvasRestoreChecked(canvases.length > 0);
            if (canvases.length === 0) {
                resetCanvasState();
            }
            return;
        }
        if (!currentProject) {
            setCanvasRestoreChecked(true);
            hydratedProjectPathRef.current = null;
            if (canvases.length > 0) {
                resetCanvasState();
            }
            return;
        }
        let cancelled = false;
        const nextProjectPath = currentProject.location || currentProjectPath || null;
        const sameProject = hydratedProjectPathRef.current === nextProjectPath;
        const hasVisibleSession = canvases.length > 0;

        setCanvasRestoreChecked(hasVisibleSession);
        if (!sameProject && !hasVisibleSession) {
            resetCanvasState();
        }
        loadCanvasesFromDB()
            .catch((error: unknown) => {
                console.error('Failed to load Well Canvases:', error);
            })
            .finally(() => {
                if (!cancelled) {
                    hydratedProjectPathRef.current = nextProjectPath;
                    setCanvasRestoreChecked(true);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [canvases.length, currentProject, currentProjectPath, loadCanvasesFromDB, projectRestoreChecked, resetCanvasState]);

    const getNextCanvasName = useCallback(() => {
        const usedIndexes = canvases
            .map((canvas) => {
                const match = canvas.name.match(/^Well Canvas (\d+)$/);
                return match ? Number.parseInt(match[1], 10) : 0;
            })
            .filter((index) => index > 0);
        const nextIndex = usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 1;
        return `Well Canvas ${nextIndex}`;
    }, [canvases]);

    return {
        backendStatus,
        currentProject,
        showHomeSetup,
        handleHomeSetupComplete,
        isDragging,
        isRestoringProject: isRestoringProject || !projectRestoreChecked || (!!currentProject && canvases.length === 0 && !canvasRestoreChecked),
        handleDragOver,
        handleDragLeave,
        handleDrop,
        getNextCanvasName,
    };
}

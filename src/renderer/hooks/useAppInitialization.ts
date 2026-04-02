import { useCallback, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../stores/canvasStore';
import { useProjectStore } from '../shared/stores/projectStore';
import { useFileDragDrop, useProjectsHomeSetup } from './useFileDragDrop';
import { useBackendAuth } from './useBackendAuth';

export function useAppInitialization() {
    const { backendStatus } = useBackendAuth();
    const currentProject = useProjectStore((s) => s.currentProject);
    const { canvases, resetCanvasState, loadCanvasesFromDB } = useCanvasStore(
        useShallow((s) => ({
            canvases: s.canvases,
            resetCanvasState: s.resetCanvasState,
            loadCanvasesFromDB: s.loadCanvasesFromDB,
        })),
    );
    const { showHomeSetup, handleHomeSetupComplete } = useProjectsHomeSetup();
    const { isDragging, handleDragOver, handleDragLeave, handleDrop } = useFileDragDrop(currentProject);

    useEffect(() => {
        if (!currentProject) {
            resetCanvasState();
            return;
        }
        resetCanvasState();
        loadCanvasesFromDB().catch((error: unknown) => {
            console.error('Failed to load Well Canvases:', error);
        });
    }, [currentProject, loadCanvasesFromDB, resetCanvasState]);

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
        handleDragOver,
        handleDragLeave,
        handleDrop,
        getNextCanvasName,
    };
}

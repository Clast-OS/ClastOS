import { useState, useCallback } from 'react';
import { useFileDragHandlers } from './useFileDragHandlers';
import { useFileDropHandlers } from './useFileDropHandlers';

export const useFileDragDrop = (currentProject: any) => {
    const [isDragging, setIsDragging] = useState(false);
    const { handleDragOver, handleDragLeave } = useFileDragHandlers(currentProject);
    const { handleDrop } = useFileDropHandlers(currentProject);

    const wrappedDragOver = useCallback((e: React.DragEvent) => {
        handleDragOver(e);
        if ((e.currentTarget as HTMLElement).getAttribute('data-dragging') === 'true') setIsDragging(true);
    }, [handleDragOver]);

    const wrappedDragLeave = useCallback(() => {
        handleDragLeave();
        setIsDragging(false);
    }, [handleDragLeave]);

    const wrappedDrop = useCallback(async (e: React.DragEvent) => {
        setIsDragging(false);
        await handleDrop(e);
    }, [handleDrop]);

    return { isDragging, handleDragOver: wrappedDragOver, handleDragLeave: wrappedDragLeave, handleDrop: wrappedDrop };
};

export { useProjectsHomeSetup } from './useProjectsHomeSetup';

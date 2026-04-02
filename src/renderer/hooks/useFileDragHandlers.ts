import { useCallback } from 'react';

interface Project {
    project_id: string;
    project_name: string;
    location: string;
    coordinate_system: string;
    unit_system: 'ft' | 'm';
}

export function useFileDragHandlers(currentProject: Project | null) {
    const handleDragOver = useCallback((e: React.DragEvent) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        if (currentProject) (e.currentTarget as HTMLElement).setAttribute('data-dragging', 'true');
    }, [currentProject]);

    const handleDragLeave = useCallback(() => {
        (document.querySelector('[data-dragging]') as HTMLElement)?.removeAttribute('data-dragging');
    }, []);

    return { handleDragOver, handleDragLeave };
}

import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore, AppView } from '../shared/stores/appStore';
import { useCanvasStore } from '../stores/canvasStore';
import { useProjectStore } from '../shared/stores/projectStore';

interface UseAppKeyboardShortcutsParams {
    getNextCanvasName: () => string;
}

export function useAppKeyboardShortcuts({ getNextCanvasName }: UseAppKeyboardShortcutsParams) {
    const { currentView, setCurrentView } = useAppStore(
        useShallow((s) => ({ currentView: s.currentView, setCurrentView: s.setCurrentView })),
    );
    const currentProject = useProjectStore((s) => s.currentProject);
    const createCanvas = useCanvasStore((s) => s.createCanvas);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!(e.metaKey || e.ctrlKey)) return;

            const viewMap: Record<string, AppView> = {
                '1': 'home',
                '2': 'wellCanvas',
                '3': 'analysis',
                '4': 'workflow',
                '5': 'settings',
                ',': 'settings',
            };

            if (viewMap[e.key] && currentProject) {
                e.preventDefault();
                setCurrentView(viewMap[e.key]);
                return;
            }

            if (e.key.toLowerCase() === 'n') {
                e.preventDefault();
                if (!currentProject) return;
                const canvasId = createCanvas(getNextCanvasName());
                setCurrentView('wellCanvas');
                useCanvasStore.getState().setActiveCanvas(canvasId);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [createCanvas, currentProject, currentView, setCurrentView, getNextCanvasName]);
}

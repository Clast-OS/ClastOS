import { useEffect } from 'react';
import { useAppStore, AppView } from '../shared/stores/appStore';
import { useCanvasStore } from '../stores/canvasStore';

interface UseAppKeyboardOptions {
    currentProject: any;
    currentView: AppView;
    canvases: any[];
}

/**
 * Hook for keyboard shortcuts (Cmd+1-5, Cmd+N, Cmd+,)
 */
export const useAppKeyboard = ({ currentProject, currentView, canvases }: UseAppKeyboardOptions) => {
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    const createCanvas = useCanvasStore((s) => s.createCanvas);

    const getNextCanvasName = () => {
        const usedIndexes = canvases
            .map((canvas) => {
                const match = canvas.name.match(/^Well Canvas (\d+)$/);
                return match ? Number.parseInt(match[1], 10) : 0;
            })
            .filter((index) => index > 0);

        const nextIndex = usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 1;
        return `Well Canvas ${nextIndex}`;
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!(e.metaKey || e.ctrlKey)) return;

            // View Switching (Cmd+1..5)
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

            // Cmd+N - New canvas
            if (e.key.toLowerCase() === 'n') {
                e.preventDefault();
                if (!currentProject) {
                    return;
                }

                const canvasId = createCanvas(getNextCanvasName());
                setCurrentView('wellCanvas');
                useCanvasStore.getState().setActiveCanvas(canvasId);
                return;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [createCanvas, currentProject, currentView, setCurrentView, canvases]);
};

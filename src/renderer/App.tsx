import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useBackendAuth } from './hooks/useBackendAuth';
import { useFileDragDrop, useProjectsHomeSetup } from './hooks/useFileDragDrop';

import StatusBar from './features/app/components/StatusBar';
import WelcomeScreen from './views/WelcomeScreen';
import ProjectHome from './views/ProjectHome';
import WellCanvasView from './views/WellCanvasView';
import AnalysisView from './views/AnalysisView';
import WorkflowView from './views/WorkflowView';
import SettingsView from './views/SettingsView';
import MainLayout from './features/app/components/MainLayout';
import { useProjectStore } from './shared/stores/projectStore';
import { useAppStore, AppView } from './shared/stores/appStore';
import { useCanvasStore } from './stores/canvasStore';

import ProjectsHomeSetup from './components/ProjectsHomeSetup';

// Declare IPC types
declare global {
    interface Window {
        electronAPI: {
            getBackendPort: () => Promise<number>;
            openFolder: () => Promise<string | null>;
            storeGet: (key: string) => Promise<any>;
            storeSet: (key: string, value: any) => Promise<void>;
            storeDelete: (key: string) => Promise<void>;
            getFilePath: (file: File) => Promise<string>;
        };
    }
}

export default function App() {
    const { backendStatus } = useBackendAuth();
    const { currentView, setCurrentView } = useAppStore(useShallow((s) => ({ currentView: s.currentView, setCurrentView: s.setCurrentView })));
    const currentProject = useProjectStore((s) => s.currentProject);
    const { canvases, createCanvas, resetCanvasState } = useCanvasStore(useShallow((s) => ({ canvases: s.canvases, createCanvas: s.createCanvas, resetCanvasState: s.resetCanvasState })));
    const { showHomeSetup, handleHomeSetupComplete } = useProjectsHomeSetup();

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
                ',': 'settings' // Cmd+,
            };

            if (viewMap[e.key] && currentProject) {
                e.preventDefault();
                setCurrentView(viewMap[e.key]);
                return;
            }

            // Other shortcuts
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


    const loadCanvasesFromDB = useCanvasStore((s) => s.loadCanvasesFromDB);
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

    // If no project is open, show Welcome Screen
    if (!currentProject) {
        return (
            <div
                className="flex flex-col h-screen w-screen bg-[#0F1117] text-white overflow-hidden font-inter"
                onDragOver={handleDragOver}
                onDrop={handleDrop}
            >
                {showHomeSetup && (
                    <ProjectsHomeSetup onComplete={handleHomeSetupComplete} />
                )}

                <div className="flex-1 flex flex-col items-center justify-center animate-in fade-in zoom-in-95 duration-500 overflow-y-auto">
                    <div className="absolute top-8 left-8 flex items-center gap-2 opacity-50 hover:opacity-100 transition-opacity z-10">
                        <div className="w-2 h-2 rounded-full bg-[#3B82F6] animate-pulse"></div>
                        <div className="text-[#3B82F6] text-[10px] tabular-nums tracking-widest font-jetbrains uppercase">{backendStatus}</div>
                    </div>

                    <WelcomeScreen onProjectCreated={() => setCurrentView('home')} />
                </div>
                <StatusBar isWelcome={true} />
            </div>
        );
    }

    // Main Shell
    return (
        <div
            className={`h-full w-full transition-colors duration-200 ${isDragging ? 'bg-blue-500/10' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <MainLayout>
                <div className="h-full w-full animate-in fade-in duration-300">
                    <div className="h-full w-full" style={{ display: currentView === 'home' ? 'block' : 'none' }}>
                        <ProjectHome />
                    </div>
                    <div className="h-full w-full" style={{ display: currentView === 'wellCanvas' ? 'block' : 'none' }}>
                        <WellCanvasView isVisible={currentView === 'wellCanvas'} />
                    </div>
                    <div className="h-full w-full" style={{ display: currentView === 'analysis' ? 'block' : 'none' }}>
                        <AnalysisView />
                    </div>
                    <div className="h-full w-full" style={{ display: currentView === 'workflow' ? 'block' : 'none' }}>
                        <WorkflowView />
                    </div>
                    <div className="h-full w-full" style={{ display: currentView === 'settings' ? 'block' : 'none' }}>
                        <SettingsView />
                    </div>
                </div>
            </MainLayout>

            {isDragging && (
                <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-blue-600/90 text-white shadow-2xl border-2 border-blue-400 animate-bounce flex items-center justify-center">
                        <span className="text-4xl leading-none font-semibold">+</span>
                    </div>
                </div>
            )}
        </div>
    );
}

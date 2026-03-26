import React, { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAuthStore } from './stores/authStore';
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
import { useLoadingStore } from './features/loading/store/loadingStore';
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
    const [backendStatus, setBackendStatus] = useState<string>('Connecting...');
    const { currentView, setCurrentView } = useAppStore(useShallow((s) => ({ currentView: s.currentView, setCurrentView: s.setCurrentView })));
    const { setUser, setIsLoading, setError } = useAuthStore(useShallow((s) => ({ setUser: s.setUser, setIsLoading: s.setIsLoading, setError: s.setError })));
    const currentProject = useProjectStore((s) => s.currentProject);
    const { canvases, createCanvas, resetCanvasState } = useCanvasStore(useShallow((s) => ({ canvases: s.canvases, createCanvas: s.createCanvas, resetCanvasState: s.resetCanvasState })));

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

    useEffect(() => {
        const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

        const waitForBackendHealth = async (port: number): Promise<boolean> => {
            for (let attempt = 0; attempt < 20; attempt += 1) {
                try {
                    const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
                    if (healthRes.ok) {
                        const healthData = await healthRes.json() as { status?: string };
                        if (healthData.status === 'ok') {
                            return true;
                        }
                    }
                } catch {
                    // Backend is still starting up.
                }

                await delay(250);
            }

            return false;
        };

        const checkBackendAndAuth = async () => {
            try {
                const port = await window.electronAPI.getBackendPort();
                const isHealthy = await waitForBackendHealth(port);

                if (!isHealthy) {
                    setBackendStatus('Backend unavailable');
                    return;
                }

                setBackendStatus('Backend connected');
                void useAppStore.getState().refreshBackendPort();

                try {
                    setIsLoading(true);
                    const authRes = await fetch(`http://127.0.0.1:${port}/auth/current-user`);
                    if (!authRes.ok) throw new Error('Authentication failed');
                    const userData = await authRes.json();
                    setUser(userData);
                } catch (authErr: unknown) {
                    const message = authErr instanceof Error ? authErr.message : 'Authentication failed';
                    console.error('Auth error:', authErr);
                    setError(message);
                } finally {
                    setIsLoading(false);
                }
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : String(err);
                setBackendStatus(`Failed to connect: ${message}`);
            }
        };

        void checkBackendAndAuth();
    }, [setUser, setIsLoading, setError]);

    const { setFiles, updateFile, setState, reset } = useLoadingStore(useShallow((s) => ({ setFiles: s.setFiles, updateFile: s.updateFile, setState: s.setState, reset: s.reset })));
    const loadCanvasesFromDB = useCanvasStore((s) => s.loadCanvasesFromDB);
    const [isDragging, setIsDragging] = useState(false);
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

    const handleDragOver = (e: React.DragEvent) => {
        // Only show file-drop UI for real file drags, not in-app curve drags
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        if (currentProject) setIsDragging(true);
    };

    const handleDragLeave = () => setIsDragging(false);

    const handleDrop = async (e: React.DragEvent) => {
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
                        well_id: null
                    })
                });

                if (!vaultRes.ok) throw new Error('Vault storage failed');
                const vaultData = await vaultRes.json();

                updateFile(fileId, {
                    status: 'reading',
                    vaultPath: vaultData.file_path
                });

            } catch (err: any) {
                updateFile(fileId, { status: 'failed', error: err.message });
            }
        }

        setState('CONFIRMED');
    };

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

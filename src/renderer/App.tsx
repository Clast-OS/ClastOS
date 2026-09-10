import { useAppInitialization } from './hooks/useAppInitialization';
import { useAppStore } from './shared/stores/appStore';
import StatusBar from './features/app/components/StatusBar';
import WelcomeScreen from './views/WelcomeScreen';
import ProjectsHomeSetup from './components/ProjectsHomeSetup';
import AppShell from './components/AppShell';
import { useAgentContextSync } from './features/agent/context/useAgentContextSync';

export default function App() {
    const { backendStatus, currentProject, showHomeSetup, handleHomeSetupComplete, isDragging, isRestoringProject, handleDragOver, handleDragLeave, handleDrop } = useAppInitialization();
    useAgentContextSync();
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    if (isRestoringProject) {
        return (
            <div className="flex h-screen w-screen items-center justify-center bg-base text-white font-inter">
                <div className="space-y-2 text-center">
                    <div className="text-sm text-slate-300">Restoring project session...</div>
                    <div className="text-[10px] font-jetbrains uppercase tracking-widest text-accentColor">{backendStatus}</div>
                </div>
            </div>
        );
    }
    if (!currentProject) {
        return (
            <div className="flex flex-col h-screen w-screen bg-base text-white overflow-hidden font-inter" onDragOver={handleDragOver} onDrop={handleDrop}>
                {showHomeSetup && <ProjectsHomeSetup onComplete={handleHomeSetupComplete} />}
                <div className="flex-1 flex flex-col items-center justify-center animate-in fade-in zoom-in-95 duration-500 overflow-y-auto">
                    <div className="absolute top-8 left-8 flex items-center gap-2 opacity-50 hover:opacity-100 transition-opacity z-10">
                        <div className="w-2 h-2 rounded-full bg-accentColor animate-pulse" />
                        <div className="text-accentColor text-[10px] tabular-nums tracking-widest font-jetbrains uppercase">{backendStatus}</div>
                    </div>
                    <WelcomeScreen onProjectCreated={() => setCurrentView('home')} />
                </div>
                <StatusBar isWelcome />
            </div>
        );
    }
    return (
        <div className={`h-full w-full transition-colors duration-200 ${isDragging ? 'bg-blue-500/10' : ''}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
            <AppShell />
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

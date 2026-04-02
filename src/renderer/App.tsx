import { useAppInitialization } from './hooks/useAppInitialization';
import { useAppKeyboardShortcuts } from './hooks/useAppKeyboardShortcuts';
import { useAppTheme } from './hooks/useAppTheme';
import StatusBar from './features/app/components/StatusBar';
import WelcomeScreen from './views/WelcomeScreen';
import ProjectHome from './views/ProjectHome';
import WellCanvasView from './views/WellCanvasView';
import AnalysisView from './views/AnalysisView';
import WorkflowView from './views/WorkflowView';
import SettingsView from './views/SettingsView';
import MainLayout from './features/app/components/MainLayout';
import ProjectsHomeSetup from './components/ProjectsHomeSetup';

export default function App() {
    const { backendStatus, currentProject, showHomeSetup, handleHomeSetupComplete, isDragging, handleDragOver, handleDragLeave, handleDrop, getNextCanvasName } = useAppInitialization();
    const { currentView, setCurrentView } = useAppTheme();
    useAppKeyboardShortcuts({ getNextCanvasName });
    if (!currentProject) {
        return (
            <div className="flex flex-col h-screen w-screen bg-[#0F1117] text-white overflow-hidden font-inter" onDragOver={handleDragOver} onDrop={handleDrop}>
                {showHomeSetup && <ProjectsHomeSetup onComplete={handleHomeSetupComplete} />}
                <div className="flex-1 flex flex-col items-center justify-center animate-in fade-in zoom-in-95 duration-500 overflow-y-auto">
                    <div className="absolute top-8 left-8 flex items-center gap-2 opacity-50 hover:opacity-100 transition-opacity z-10">
                        <div className="w-2 h-2 rounded-full bg-[#3B82F6] animate-pulse" />
                        <div className="text-[#3B82F6] text-[10px] tabular-nums tracking-widest font-jetbrains uppercase">{backendStatus}</div>
                    </div>
                    <WelcomeScreen onProjectCreated={() => setCurrentView('home')} />
                </div>
                <StatusBar isWelcome />
            </div>
        );
    }
    return (
        <div className={`h-full w-full transition-colors duration-200 ${isDragging ? 'bg-blue-500/10' : ''}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
            <MainLayout>
                <div className="h-full w-full animate-in fade-in duration-300">
                    <div className="h-full w-full" style={{ display: currentView === 'home' ? 'block' : 'none' }}><ProjectHome /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'wellCanvas' ? 'block' : 'none' }}><WellCanvasView isVisible={currentView === 'wellCanvas'} /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'analysis' ? 'block' : 'none' }}><AnalysisView /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'workflow' ? 'block' : 'none' }}><WorkflowView /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'settings' ? 'block' : 'none' }}><SettingsView /></div>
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

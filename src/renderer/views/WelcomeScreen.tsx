import React, { useEffect, useState } from 'react';
import NewProjectPanel from '../components/NewProjectPanel';
import { Folder, Plus, Database, FlaskConical, PlayCircle, AlertCircle, Clock, MapPin, Loader2 } from 'lucide-react';
import { useProjectStore } from '../shared/stores/projectStore';

interface Project {
    name: string;
    path: string;
    last_opened?: string;
    well_count?: number;
    unit_system?: 'ft' | 'm';
    notFound?: boolean;
}

interface WelcomeScreenProps {
    onProjectCreated: () => void;
}

const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onProjectCreated }) => {
    const setActiveProject = useProjectStore((s) => s.setActiveProject);
    const [showNewProject, setShowNewProject] = useState(false);
    const [recentProjects, setRecentProjects] = useState<Project[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [openingProjectPath, setOpeningProjectPath] = useState<string | null>(null);

    useEffect(() => {
        const loadProjects = async () => {
            setIsLoading(true);
            try {
                const homePath = await window.electronAPI.storeGet('projectsHomePath');
                const recent = await window.electronAPI.storeGet('recentProjects') || [];

                if (homePath) {
                    const port = await window.electronAPI.getBackendPort();
                    const res = await fetch(`http://127.0.0.1:${port}/projects/discover?path=${encodeURIComponent(homePath)}`);
                    if (res.ok) {
                        const discovered = await res.json();

                        // Merge logic
                        const merged = [...recent];
                        discovered.forEach((d: Project) => {
                            if (!merged.find(p => p.path === d.path)) {
                                merged.push(d);
                            }
                        });

                        setRecentProjects(merged.slice(0, 10));
                    }
                } else {
                    setRecentProjects(recent.slice(0, 10));
                }
            } catch (err) {
                console.error('Failed to discover projects:', err);
            } finally {
                setIsLoading(false);
            }
        };

        loadProjects();
    }, []);

    const handleOpenProject = async (path: string) => {
        if (openingProjectPath) return; // Prevent double clicks

        try {
            setOpeningProjectPath(path);
            const port = await window.electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/projects/open`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project_path: path })
            });

            if (res.ok) {
                const data = await res.json();

                // Update store
                setActiveProject({
                    project_id: data.project.project_id || 'unknown',
                    project_name: data.project.name,
                    location: path,
                    coordinate_system: data.project.coordinate_system,
                    unit_system: data.project.unit_system as 'ft' | 'm'
                });
                await window.electronAPI.storeSet('currentProjectPath', path);

                // Refresh browser immediately
                useProjectStore.getState().refreshProjectBrowser();

                // Update recent projects history
                const recent = await window.electronAPI.storeGet('recentProjects') || [];
                const updated = [data.project, ...recent.filter((p: any) => p.path !== path)].slice(0, 10);
                await window.electronAPI.storeSet('recentProjects', updated);

                onProjectCreated(); // Trigger navigation in App.tsx
            } else {
                const error = await res.json();
                alert(`Failed to open project: ${error.detail}`);
            }
        } catch (err) {
            console.error('Open project error:', err);
        } finally {
            setOpeningProjectPath(null);
        }
    };

    const handleBrowseOpen = async () => {
        const path = await window.electronAPI.openFolder();
        if (path) {
            handleOpenProject(path);
        }
    };

    return (
        <div className="flex flex-col items-center justify-center min-h-screen w-full px-8 py-12 space-y-16 max-w-6xl mx-auto">
            <div className="text-center space-y-4">
                <h1 className="text-7xl font-bold tracking-tight text-white font-inter">
                    Clast<span className="text-[#3B82F6]">OS</span>
                </h1>
                <p className="text-[#94A3B8] text-xl max-w-lg mx-auto font-medium">
                    The open-source petrophysics operating system.
                    <span className="block text-sm mt-2 opacity-60 font-normal">Local-first • AI-native • Extensible</span>
                </p>
            </div>

            {/* Recent Projects Section */}
            <div className="w-full space-y-6">
                <div className="flex items-center gap-3">
                    <Clock className="w-4 h-4 text-[#3B82F6]" />
                    <h2 className="text-[#F0F4F8] text-xs font-semibold tracking-[0.15em] uppercase">Recent Projects</h2>
                    <div className="h-[1px] flex-1 bg-gradient-to-r from-[#30363D] to-transparent ml-2"></div>
                </div>

                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="h-[120px] bg-[#161B22]/50 border border-[#30363D]/50 rounded-xl animate-pulse"></div>
                        ))}
                    </div>
                ) : recentProjects.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {recentProjects.slice(0, 6).map((project) => {
                            const isOpening = openingProjectPath === project.path;
                            return (
                                <button
                                    key={project.path}
                                    onClick={() => handleOpenProject(project.path)}
                                    disabled={!!openingProjectPath}
                                    className={`group relative flex flex-col p-5 bg-[#1C2128] border border-[#30363D] hover:border-[#3B82F6] rounded-xl text-left transition-all hover:translate-y-[-2px] hover:shadow-2xl hover:shadow-blue-500/10 ${project.notFound ? 'border-red-500/50 opacity-80' : ''} ${isOpening ? 'opacity-50 cursor-wait' : ''}`}
                                >
                                    {isOpening && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-[#1C2128]/20 z-10 rounded-xl">
                                            <Loader2 className="w-8 h-8 text-[#3B82F6] animate-spin" />
                                        </div>
                                    )}
                                    <div className="flex justify-between items-start mb-3">
                                        <h3 className="text-[#F0F4F8] font-bold text-lg group-hover:text-white transition-colors truncate pr-4">
                                            {project.name}
                                        </h3>
                                        {project.unit_system && (
                                            <span className="px-2 py-0.5 bg-[#2D333B] text-[#94A3B8] font-jetbrains text-[10px] rounded border border-[#30363D]">
                                                {project.unit_system}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 text-[#94A3B8] text-xs mb-4">
                                        <MapPin className="w-3 h-3" />
                                        <span className="truncate opacity-60">{project.path}</span>
                                    </div>

                                    <div className="flex items-center justify-between mt-auto pt-3 border-t border-[#30363D]/50">
                                        <div className="flex items-center gap-2">
                                            <Database className="w-3.5 h-3.5 text-[#3B82F6]" />
                                            <span className="text-[#94A3B8] text-sm font-medium">{project.well_count || 0} wells</span>
                                        </div>
                                        {project.notFound && (
                                            <div className="flex items-center gap-1.5 text-[#EF4444] text-xs font-semibold">
                                                <AlertCircle className="w-3.5 h-3.5" />
                                                <span>Folder not found</span>
                                            </div>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center p-12 bg-[#161B22]/30 border border-dashed border-[#30363D] rounded-2xl">
                        <Folder className="w-12 h-12 text-[#30363D] mb-4" />
                        <p className="text-[#94A3B8] text-sm italic">No recent projects. create one below to get started.</p>
                    </div>
                )}
            </div>

            {/* Quick Actions Section */}
            <div className="w-full space-y-6">
                <div className="flex items-center gap-3">
                    <Plus className="w-5 h-5 text-[#3B82F6]" />
                    <h2 className="text-[#F0F4F8] text-xs font-semibold tracking-[0.15em] uppercase">Quick Actions</h2>
                    <div className="h-[1px] flex-1 bg-gradient-to-r from-[#30363D] to-transparent ml-2"></div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <button
                        onClick={() => setShowNewProject(true)}
                        disabled={!!openingProjectPath}
                        className="group flex flex-col p-6 bg-[#161B22] border border-[#30363D] hover:border-[#3B82F6] rounded-xl text-left transition-all hover:bg-[#1C2128] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <div className="bg-[#3B82F6]/10 p-2.5 rounded-lg w-fit mb-4 group-hover:bg-[#3B82F6]/20 transition-colors">
                            <Plus className="text-[#3B82F6] w-6 h-6" />
                        </div>
                        <div className="text-white font-bold mb-1">New Project</div>
                        <p className="text-[#94A3B8] text-[11px] leading-relaxed">Start fresh with a dedicated project workspace.</p>
                    </button>

                    <button
                        onClick={handleBrowseOpen}
                        disabled={!!openingProjectPath}
                        className="group flex flex-col p-6 bg-[#161B22] border border-[#30363D] hover:border-[#3B82F6] rounded-xl text-left transition-all hover:bg-[#1C2128] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <div className="bg-emerald-500/10 p-2.5 rounded-lg w-fit mb-4 group-hover:bg-emerald-500/20 transition-colors">
                            {openingProjectPath && !recentProjects.find(p => p.path === openingProjectPath) ? (
                                <Loader2 className="text-emerald-500 w-6 h-6 animate-spin" />
                            ) : (
                                <Folder className="text-emerald-500 w-6 h-6" />
                            )}
                        </div>
                        <div className="text-white font-bold mb-1">
                            {openingProjectPath && !recentProjects.find(p => p.path === openingProjectPath) ? 'Opening...' : 'Open Project'}
                        </div>
                        <p className="text-[#94A3B8] text-[11px] leading-relaxed">Browse your computer for an existing workspace.</p>
                    </button>

                    <button
                        className="group flex flex-col p-6 bg-[#161B22] border border-[#30363D] hover:border-[#30363D]/50 rounded-xl text-left transition-all opacity-50 cursor-not-allowed grayscale"
                    >
                        <div className="bg-purple-500/10 p-2.5 rounded-lg w-fit mb-4">
                            <FlaskConical className="text-purple-500 w-6 h-6" />
                        </div>
                        <div className="text-white font-bold mb-1">Sample Data</div>
                        <p className="text-[#94A3B8] text-[11px] leading-relaxed">Explore features with ready-to-use well datasets.</p>
                    </button>

                    <button
                        className="group flex flex-col p-6 bg-[#161B22] border border-[#30363D] hover:border-[#30363D]/50 rounded-xl text-left transition-all opacity-50 cursor-not-allowed grayscale"
                    >
                        <div className="bg-amber-500/10 p-2.5 rounded-lg w-fit mb-4">
                            <PlayCircle className="text-amber-500 w-6 h-6" />
                        </div>
                        <div className="text-white font-bold mb-1">Interactive Demo</div>
                        <p className="text-[#94A3B8] text-[11px] leading-relaxed">Guided tour of the ClastOS platform ecosystem.</p>
                    </button>
                </div>
            </div>

            {showNewProject && (
                <NewProjectPanel
                    onCancel={() => setShowNewProject(false)}
                    onSuccess={() => {
                        setShowNewProject(false);
                        onProjectCreated();
                    }}
                />
            )}
        </div>
    );
};

export default WelcomeScreen;

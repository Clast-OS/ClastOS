import React, { useEffect, useState } from 'react';
import NewProjectPanel from '../components/NewProjectPanel';
import RecentProjectsSection from './RecentProjectsSection';
import QuickActionsSection from './QuickActionsSection';
import { useProjectOpener } from './useProjectOpener';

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
    const [showNewProject, setShowNewProject] = useState(false);
    const [recentProjects, setRecentProjects] = useState<Project[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const { openingProjectPath, handleOpenProject, handleBrowseOpen } = useProjectOpener(onProjectCreated);

    useEffect(() => {
        const loadProjects = async () => {
            setIsLoading(true);
            try {
                const homePath = await window.electronAPI.storeGet('projectsHomePath');
                const rawRecent = (await window.electronAPI.storeGet('recentProjects')) || [];
                const recent = rawRecent
                    .filter((project: Project) => typeof project?.path === 'string' && project.path.length > 0);
                if (recent.length !== rawRecent.length) {
                    await window.electronAPI.storeSet('recentProjects', recent);
                }
                if (homePath) {
                    const port = await window.electronAPI.getBackendPort();
                    const res = await fetch(`http://127.0.0.1:${port}/projects/discover?path=${encodeURIComponent(homePath)}`);
                    if (res.ok) {
                        const discovered = await res.json();
                        const merged = [...recent];
                        discovered.forEach((d: Project) => {
                            if (!merged.find(p => p.path === d.path)) merged.push(d);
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

    return (
        <div className="flex flex-col items-center justify-center min-h-screen w-full px-8 py-12 space-y-16 max-w-6xl mx-auto">
            <div className="text-center space-y-4">
                <h1 className="text-7xl font-bold tracking-tight text-white font-inter">Clast<span className="text-accentColor">OS</span></h1>
                <p className="text-text-secondary text-xl max-w-lg mx-auto font-medium">The open-source petrophysics operating system.<span className="block text-sm mt-2 opacity-60 font-normal">Local-first • AI-native • Extensible</span></p>
            </div>
            <RecentProjectsSection isLoading={isLoading} projects={recentProjects} openingProjectPath={openingProjectPath} onOpen={handleOpenProject} />
            <QuickActionsSection openingProjectPath={openingProjectPath} recentProjectPaths={recentProjects.map(p => p.path)} onNewProject={() => setShowNewProject(true)} onBrowseOpen={handleBrowseOpen} />
            {showNewProject && <NewProjectPanel onCancel={() => setShowNewProject(false)} onSuccess={() => { setShowNewProject(false); onProjectCreated(); }} />}
        </div>
    );
};

export default WelcomeScreen;

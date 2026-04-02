import React from 'react';
import { Folder, Clock } from 'lucide-react';
import ProjectCard from './ProjectCard';

interface Project {
    name: string;
    path: string;
    well_count?: number;
    unit_system?: 'ft' | 'm';
    notFound?: boolean;
}

interface RecentProjectsSectionProps {
    isLoading: boolean;
    projects: Project[];
    openingProjectPath: string | null;
    onOpen: (path: string) => void;
}

const RecentProjectsSection: React.FC<RecentProjectsSectionProps> = ({ isLoading, projects, openingProjectPath, onOpen }) => (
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
        ) : projects.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {projects.slice(0, 6).map((project) => (
                    <ProjectCard key={project.path} project={project} isOpening={openingProjectPath === project.path} disabled={!!openingProjectPath} onOpen={onOpen} />
                ))}
            </div>
        ) : (
            <div className="flex flex-col items-center justify-center p-12 bg-[#161B22]/30 border border-dashed border-[#30363D] rounded-2xl">
                <Folder className="w-12 h-12 text-[#30363D] mb-4" />
                <p className="text-[#94A3B8] text-sm italic">No recent projects. Create one below to get started.</p>
            </div>
        )}
    </div>
);

export default RecentProjectsSection;

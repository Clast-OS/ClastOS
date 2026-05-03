import { MapPin, Database, AlertCircle, Loader2 } from 'lucide-react';

interface Project {
    name: string;
    path: string;
    well_count?: number;
    unit_system?: 'ft' | 'm';
    notFound?: boolean;
}

interface ProjectCardProps {
    project: Project;
    isOpening: boolean;
    disabled: boolean;
    onOpen: (path: string) => void;
}

const ProjectCard: React.FC<ProjectCardProps> = ({ project, isOpening, disabled, onOpen }) => (
    <button
        onClick={() => onOpen(project.path)}
        disabled={disabled}
        className={`group relative flex flex-col p-5 bg-surface border border-borderColor hover:border-accentColor rounded-xl text-left transition-all hover:translate-y-[-2px] hover:shadow-2xl hover:shadow-blue-500/10 ${project.notFound ? 'border-red-500/50 opacity-80' : ''} ${isOpening ? 'opacity-50 cursor-wait' : ''}`}
    >
        {isOpening && (
            <div className="absolute inset-0 flex items-center justify-center bg-surface/20 z-10 rounded-xl">
                <Loader2 className="w-8 h-8 text-accentColor animate-spin" />
            </div>
        )}
        <div className="flex justify-between items-start mb-3">
            <h3 className="text-text-primary font-bold text-lg group-hover:text-white transition-colors truncate pr-4">{project.name}</h3>
            {project.unit_system && (
                <span className="px-2 py-0.5 bg-elevated text-text-secondary font-jetbrains text-[10px] rounded border border-borderColor">{project.unit_system}</span>
            )}
        </div>
        <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-4">
            <MapPin className="w-3 h-3" />
            <span className="truncate opacity-60">{project.path}</span>
        </div>
        <div className="flex items-center justify-between mt-auto pt-3 border-t border-borderColor/50">
            <div className="flex items-center gap-2">
                <Database className="w-3.5 h-3.5 text-accentColor" />
                <span className="text-text-secondary text-sm font-medium">{project.well_count || 0} wells</span>
            </div>
            {project.notFound && (
                <div className="flex items-center gap-1.5 text-error text-xs font-semibold">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Folder not found</span>
                </div>
            )}
        </div>
    </button>
);

export default ProjectCard;

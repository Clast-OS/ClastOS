import React from 'react';
import { Plus, Folder, FlaskConical, PlayCircle, Loader2 } from 'lucide-react';
import QuickActionCard from './QuickActionCard';

interface QuickActionsSectionProps {
    openingProjectPath: string | null;
    recentProjectPaths: string[];
    onNewProject: () => void;
    onBrowseOpen: () => void;
}

const QuickActionsSection: React.FC<QuickActionsSectionProps> = ({ openingProjectPath, recentProjectPaths, onNewProject, onBrowseOpen }) => {
    const isOpeningExternal = !!openingProjectPath && !recentProjectPaths.includes(openingProjectPath);
    return (
        <div className="w-full space-y-6">
            <div className="flex items-center gap-3">
                <Plus className="w-5 h-5 text-accentColor" />
                <h2 className="text-text-primary text-xs font-semibold tracking-[0.15em] uppercase">Quick Actions</h2>
                <div className="h-[1px] flex-1 bg-gradient-to-r from-borderColor to-transparent ml-2"></div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <QuickActionCard icon={Plus} title="New Project" description="Start fresh with a dedicated project workspace." iconBgClass="bg-accentColor/10 group-hover:bg-accentColor/20" iconColorClass="text-accentColor" enabled={!openingProjectPath} onClick={onNewProject} />
                <QuickActionCard icon={isOpeningExternal ? Loader2 : Folder} title={isOpeningExternal ? 'Opening...' : 'Open Project'} description="Browse your computer for an existing workspace." iconBgClass="bg-emerald-500/10 group-hover:bg-emerald-500/20" iconColorClass="text-emerald-500" enabled={!openingProjectPath} onClick={onBrowseOpen} />
                <QuickActionCard icon={FlaskConical} title="Sample Data" description="Explore features with ready-to-use well datasets." iconBgClass="bg-purple-500/10" iconColorClass="text-purple-500" enabled={false} />
                <QuickActionCard icon={PlayCircle} title="Interactive Demo" description="Guided tour of the ClastOS platform ecosystem." iconBgClass="bg-amber-500/10" iconColorClass="text-amber-500" enabled={false} />
            </div>
        </div>
    );
};

export default QuickActionsSection;

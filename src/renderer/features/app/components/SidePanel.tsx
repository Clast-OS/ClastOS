import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Layers, BarChart2, FlaskConical, GitBranch, Settings } from 'lucide-react';
import { useAppStore, type AppView } from '../../../shared/stores/appStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import ProjectBrowser from '../../../components/ProjectBrowser';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

const SidePanel: React.FC = () => {
    const { currentView, setCurrentView } = useAppStore(useShallow((s) => ({ currentView: s.currentView, setCurrentView: s.setCurrentView })));
    const currentProject = useProjectStore((s) => s.currentProject);

    const navigationItems: { id: AppView; icon: React.ElementType; label: string; shortcut: string }[] = [
        { id: 'home', icon: Layers, label: 'Project Home', shortcut: 'Cmd+1' },
        { id: 'wellCanvas', icon: BarChart2, label: 'Well Canvas', shortcut: 'Cmd+2' },
        { id: 'analysis', icon: FlaskConical, label: 'Analysis', shortcut: 'Cmd+3' },
        { id: 'workflow', icon: GitBranch, label: 'Workflow', shortcut: 'Cmd+4' },
        { id: 'settings', icon: Settings, label: 'Settings', shortcut: 'Cmd+5' },
    ];

    return (
        <div className="flex h-full select-none">
            {/* Icon Bar – 48px wide */}
            <div className="w-[48px] h-full bg-[#0D1117] border-r border-[#1E2530] flex flex-col items-center py-4 gap-2">
                {navigationItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentView === item.id;

                    return (
                        <button
                            key={item.id}
                            onClick={() => setCurrentView(item.id)}
                            className={cn(
                                "group relative w-full flex items-center justify-center py-3 transition-colors",
                                isActive ? "bg-[#1E2530] border-l-2 border-[#3B82F6]" : "hover:bg-[#1E2530]"
                            )}
                        >
                            <Icon
                                size={18}
                                strokeWidth={1.5}
                                className={cn(
                                    "transition-colors",
                                    isActive ? "text-[#F0F4F8]" : "text-[#64748B] group-hover:text-[#F0F4F8]"
                                )}
                            />

                            {/* Tooltip */}
                            <div className="absolute left-[54px] px-2 py-1 bg-[#1E2530] text-[11px] text-[#F0F4F8] border border-[#30363D] rounded shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-[60]">
                                {item.label} ({item.shortcut})
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Project Browser – 240px wide */}
            <div className="w-[240px] h-full bg-[#0D1117] border-r border-[#1E2530]">
                {currentProject ? (
                    <ProjectBrowser />
                ) : (
                    <div className="p-4 h-full flex items-center justify-center text-center">
                        <span className="text-[12px] text-[#64748B] font-inter italic">
                            Open a project to get started
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
};

export default SidePanel;

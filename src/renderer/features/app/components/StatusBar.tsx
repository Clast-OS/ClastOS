import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAuthStore } from '../../../stores/authStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { useAppStore } from '../../../shared/stores/appStore';

interface StatusBarProps {
    isWelcome?: boolean;
}

const StatusBar: React.FC<StatusBarProps> = ({ isWelcome }) => {
    const { user, isLoading } = useAuthStore(useShallow((s) => ({ user: s.user, isLoading: s.isLoading })));
    const { currentProject, wells } = useProjectStore(useShallow((s) => ({ currentProject: s.currentProject, wells: s.wells })));
    const cursorDepth = useAppStore((s) => s.cursorDepth);

    return (
        <div className="h-[28px] bg-base border-t border-elevated flex items-center justify-between px-3 text-[11px] text-text-muted font-jetbrains select-none z-50">
            {/* Left side – Status & Project */}
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-success shadow-[0_0_8px_rgba(16,185,129,0.4)]"></span>
                    <span className="font-bold text-success uppercase tracking-wider">READY</span>
                </div>

                {currentProject && (
                    <div className="flex items-center gap-2 border-l border-elevated pl-4">
                        <span className="text-text-primary font-bold uppercase tracking-tight">
                            {currentProject.project_name}
                        </span>
                    </div>
                )}
            </div>

            {/* Right side – Metadata */}
            <div className="flex items-center gap-6">
                {!isWelcome && (
                    <>
                        <div className="flex items-center gap-1">
                            <span className="text-text-disabled">DEPTH:</span>
                            <span className="text-text-primary tabular-nums">
                                {cursorDepth === null ? '---,--' : cursorDepth.toFixed(2)}
                            </span>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-text-disabled">ZOOM:</span>
                            <span className="text-text-primary tabular-nums">1.0x</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-text-disabled">WELLS:</span>
                            <span className="text-text-primary tabular-nums">{wells.length}</span>
                        </div>
                    </>
                )}

                <div className="flex items-center gap-2 border-l border-elevated pl-6 h-full">
                    {isLoading ? (
                        <span className="animate-pulse">ENV DETECTION...</span>
                    ) : (
                        <span className="text-text-secondary lowercase transition-colors hover:text-text-primary">
                            {user?.username}@{user?.machine_name}
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
};

export default StatusBar;

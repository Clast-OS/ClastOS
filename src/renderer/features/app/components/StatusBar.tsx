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
        <div className="h-[28px] bg-[#0D1117] border-t border-[#1E2530] flex items-center justify-between px-3 text-[11px] text-[#64748B] font-jetbrains select-none z-50">
            {/* Left side – Status & Project */}
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.4)]"></span>
                    <span className="font-bold text-[#10B981] uppercase tracking-wider">READY</span>
                </div>

                {currentProject && (
                    <div className="flex items-center gap-2 border-l border-[#1E2530] pl-4">
                        <span className="text-[#F0F4F8] font-bold uppercase tracking-tight">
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
                            <span className="text-[#4B5563]">DEPTH:</span>
                            <span className="text-[#F0F4F8] tabular-nums">
                                {cursorDepth === null ? '---,--' : cursorDepth.toFixed(2)}
                            </span>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-[#4B5563]">ZOOM:</span>
                            <span className="text-[#F0F4F8] tabular-nums">1.0x</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-[#4B5563]">WELLS:</span>
                            <span className="text-[#F0F4F8] tabular-nums">{wells.length}</span>
                        </div>
                    </>
                )}

                <div className="flex items-center gap-2 border-l border-[#1E2530] pl-6 h-full">
                    {isLoading ? (
                        <span className="animate-pulse">ENV DETECTION...</span>
                    ) : (
                        <span className="text-[#94A3B8] lowercase transition-colors hover:text-[#F0F4F8]">
                            {user?.username}@{user?.machine_name}
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
};

export default StatusBar;

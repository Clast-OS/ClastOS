import React, { useState, useRef, useEffect } from 'react';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { getPlotsByGroup } from '../plots';
import type { PlotRegistration } from '../plots/types';

const TopNav: React.FC = () => {
    const openPlotInWorkspace = useWorkspaceStore((s) => s.openPlotInWorkspace);
    const workspaces = useWorkspaceStore((s) => s.workspaces);
    const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
    const [plotDropdownOpen, setPlotDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!plotDropdownOpen) return;
        const handler = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setPlotDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [plotDropdownOpen]);

    const handleOpenPlot = (r: PlotRegistration) => {
        console.log('[plot] opening:', r.displayName);
        if (workspaces.length === 0) {
            console.log('[plot] no workspaces, creating Pane 1');
            createWorkspace('Pane 1');
        }
        openPlotInWorkspace(r.type);
        setPlotDropdownOpen(false);
    };

    const groups = getPlotsByGroup();

    return (
        <div className="flex items-center gap-6">
            <div className="relative" ref={dropdownRef}>
                <button
                    type="button"
                    onClick={() => setPlotDropdownOpen(!plotDropdownOpen)}
                    className={`text-[13px] font-medium transition-colors ${plotDropdownOpen ? 'text-[#F0F4F8] underline underline-offset-4' : 'text-[#94A3B8] hover:text-[#CBD5E1]'}`}
                >
                    Plot
                </button>
                {plotDropdownOpen && (
                    <div className="absolute top-full left-0 mt-1 w-64 bg-[#1A1D27] border border-[#30363D] rounded-[6px] shadow-lg py-1 z-50 max-h-80 overflow-y-auto">
                        {Object.entries(groups).map(([groupName, plots]) => (
                            <div key={groupName}>
                                <p className="text-[10px] text-slate-500 px-3 py-1 uppercase tracking-wider font-medium">
                                    {groupName}
                                </p>
                                {plots.map((plot: PlotRegistration) => (
                                    <button
                                        key={plot.type}
                                        type="button"
                                        onClick={() => handleOpenPlot(plot)}
                                        className="flex items-center w-full px-3 py-2 text-[13px] text-[#CBD5E1] hover:bg-[#252D3A] transition-colors"
                                    >
                                        <plot.icon size={14} className="mr-2 text-[#64748B] shrink-0" />
                                        <span>{plot.displayName}</span>
                                        <span className="ml-auto text-[11px] text-slate-500 truncate max-w-[120px]">
                                            {plot.description}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        ))}
                    </div>
                )}
            </div>
            <button
                type="button"
                className="text-[13px] font-medium text-[#94A3B8] hover:text-[#CBD5E1] transition-colors"
            >
                Workflow
            </button>
            <button
                type="button"
                className="text-[13px] font-medium text-[#94A3B8] hover:text-[#CBD5E1] transition-colors"
            >
                Dashboard
            </button>
        </div>
    );
};

export default TopNav;

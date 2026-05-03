import React, { useState, useRef, useEffect } from 'react';
import { Save, Sparkles, Settings, Upload } from 'lucide-react';
import { useAppStore } from '../../../shared/stores/appStore';
import { useWorkspaceStore } from '../../../stores/workspaceStore';
import { getPlotsByGroup } from '../../../plots';
import type { PlotRegistration } from '../../../plots/types';
import { useImportWizardStore } from '../../import-wizard';

const Toolbar: React.FC = () => {
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    const toggleAgentPanelOpen = useAppStore((s) => s.toggleAgentPanelOpen);
    const openPlotInWorkspace = useWorkspaceStore((s) => s.openPlotInWorkspace);
    const workspaces = useWorkspaceStore((s) => s.workspaces);
    const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
    const openImportWizard = useImportWizardStore((s) => s.open);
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
        if (workspaces.length === 0) {
            createWorkspace('Workspace 1');
        }
        openPlotInWorkspace(r.type);
        setPlotDropdownOpen(false);
    };

    const handleDashboard = () => {
        console.log('Dashboard coming soon');
    };

    const groups = getPlotsByGroup();

    return (
        <div className="flex items-center gap-6 z-50 select-none">
            {/* Plot menu */}
            <div className="relative" ref={dropdownRef}>
                <button
                    type="button"
                    onClick={() => setPlotDropdownOpen(!plotDropdownOpen)}
                    className={`text-[13px] font-medium transition-colors ${plotDropdownOpen ? 'text-text-primary underline underline-offset-4' : 'text-text-secondary hover:text-text-primary'}`}
                >
                    Plot
                </button>
                {plotDropdownOpen && (
                    <div className="absolute top-full left-0 mt-1 w-64 bg-surface border border-borderColor rounded-[6px] shadow-lg py-1 z-50 max-h-80 overflow-y-auto">
                        {Object.entries(groups).map(([groupName, plots]) => (
                            <div key={groupName}>
                                <p className="text-[10px] text-slate-500 px-3 py-1 uppercase tracking-wider font-medium">
                                    {groupName}
                                </p>
                                {plots.map(plot => (
                                    <button
                                        key={plot.type}
                                        type="button"
                                        onClick={() => handleOpenPlot(plot)}
                                        className="flex items-center w-full px-3 py-2 text-[13px] text-text-primary hover:bg-[#252D3A] transition-colors"
                                    >
                                        <plot.icon size={14} className="mr-2 text-text-muted shrink-0" />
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

            {/* Dashboard */}
            <button
                type="button"
                onClick={handleDashboard}
                className="text-[13px] font-medium text-text-secondary hover:text-text-primary transition-colors"
            >
                Dashboard
            </button>

            {/* Icons */}
            <div className="flex items-center gap-[4px]">
                <ToolbarButton
                    icon={Upload}
                    tooltip="Import wizard"
                    onClick={openImportWizard}
                />
                <ToolbarButton
                    icon={Save}
                    tooltip="Save (Cmd+S)"
                    onClick={() => console.log('Save placeholder')}
                />
                <ToolbarButton
                    icon={Sparkles}
                    tooltip="AI Agent (Cmd+Space)"
                    color="var(--color-agent)"
                    onClick={toggleAgentPanelOpen}
                />
                <ToolbarButton
                    icon={Settings}
                    tooltip="Settings (Cmd+,)"
                    onClick={() => setCurrentView('settings')}
                />
            </div>
        </div>
    );
};

interface ToolbarButtonProps {
    icon: React.ElementType;
    tooltip: string;
    onClick: () => void;
    color?: string;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({ icon: Icon, tooltip, onClick, color }) => (
    <button
        onClick={onClick}
        className="group relative p-2 rounded-[6px] transition-colors hover:bg-elevated"
        title={tooltip}
    >
        <Icon
            size={16}
            strokeWidth={1.5}
            color={color || 'var(--color-text-muted)'}
            className="transition-colors group-hover:text-text-primary"
        />
    </button>
);

export default Toolbar;

import React, { useState, useRef, useEffect } from 'react';
import { Save, Sparkles, Settings, BarChart3, LayoutDashboard } from 'lucide-react';
import { useAppStore } from '../../../shared/stores/appStore';
import { useWorkspaceStore } from '../../../stores/workspaceStore';

const Toolbar: React.FC = () => {
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    const openDocument = useWorkspaceStore((s) => s.openDocument);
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

    const handleOpenWellCanvas = () => {
        openDocument({ id: `wc-${Date.now()}`, type: 'well_canvas', title: 'Well Canvas' });
        setPlotDropdownOpen(false);
    };

    const handleOpenCrossplot = () => {
        openDocument({ id: `cp-${Date.now()}`, type: 'crossplot', title: 'Crossplot' });
        setPlotDropdownOpen(false);
    };

    const handleOpenWorkflow = () => {
        openDocument({ id: `wf-${Date.now()}`, type: 'workflow', title: 'Workflow' });
    };

    const handleDashboard = () => {
        // Placeholder — Coming soon toast
        console.log('Dashboard coming soon');
    };

    return (
        <div className="h-[40px] w-full bg-[#0F1117] border-b border-[#1E2530] flex items-center justify-between px-4 z-50 select-none">
            {/* Left side – Brand */}
            <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-[#3B82F6] rounded-[4px] flex items-center justify-center">
                    <span className="text-[12px] font-bold text-white font-inter">C</span>
                </div>
                <span className="text-[13px] font-bold text-[#F0F4F8] tracking-tight font-inter">
                    Clast<span className="text-[#3B82F6]">OS</span>
                </span>
            </div>

            {/* Center – Navigation */}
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
                        <div className="absolute top-full left-0 mt-1 w-48 bg-[#1A1D27] border border-[#30363D] rounded-[6px] shadow-lg py-1 z-50">
                            <button
                                type="button"
                                onClick={handleOpenWellCanvas}
                                className="flex items-center w-full px-3 py-2 text-[13px] text-[#CBD5E1] hover:bg-[#252D3A] transition-colors"
                            >
                                <BarChart3 size={14} className="mr-2 text-[#64748B]" />
                                Well Canvas
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenCrossplot}
                                className="flex items-center w-full px-3 py-2 text-[13px] text-[#CBD5E1] hover:bg-[#252D3A] transition-colors"
                            >
                                <LayoutDashboard size={14} className="mr-2 text-[#64748B]" />
                                Crossplot
                            </button>
                        </div>
                    )}
                </div>
                <button
                    type="button"
                    onClick={handleOpenWorkflow}
                    className="text-[13px] font-medium text-[#94A3B8] hover:text-[#CBD5E1] transition-colors"
                >
                    Workflow
                </button>
                <button
                    type="button"
                    onClick={handleDashboard}
                    className="text-[13px] font-medium text-[#94A3B8] hover:text-[#CBD5E1] transition-colors"
                >
                    Dashboard
                </button>
            </div>

            {/* Right side – Actions */}
            <div className="flex items-center gap-[4px]">
                <ToolbarButton
                    icon={Save}
                    tooltip="Save (Cmd+S)"
                    onClick={() => console.log('Save placeholder')}
                />
                <ToolbarButton
                    icon={Sparkles}
                    tooltip="AI Agent (Cmd+Space)"
                    color="#8B5CF6"
                    onClick={() => console.log('Agent clicked')}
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
        className="group relative p-2 rounded-[6px] transition-colors hover:bg-[#1E2530]"
        title={tooltip}
    >
        <Icon
            size={16}
            strokeWidth={1.5}
            color={color || '#64748B'}
            className="transition-colors group-hover:text-[#F0F4F8]"
        />
    </button>
);

export default Toolbar;

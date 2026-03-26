import React from 'react';
import { Plus, Save, Sparkles, Settings } from 'lucide-react';
import { useAppStore } from '../../../shared/stores/appStore';

const Toolbar: React.FC = () => {
    const setCurrentView = useAppStore((s) => s.setCurrentView);

    return (
        <div className="h-[40px] w-full bg-[#0D1117] border-b border-[#1E2530] flex items-center justify-between px-4 z-50 select-none">
            {/* Left side – Brand */}
            <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-[#3B82F6] rounded-[4px] flex items-center justify-center">
                    <span className="text-[12px] font-bold text-white font-inter">C</span>
                </div>
                <span className="text-[13px] font-bold text-[#F0F4F8] tracking-tight font-inter">
                    Clast<span className="text-[#3B82F6]">OS</span>
                </span>
            </div>

            {/* Right side – Actions */}
            <div className="flex items-center gap-[4px]">
                <ToolbarButton
                    icon={Plus}
                    tooltip="New Display (Cmd+N)"
                    onClick={() => alert('New Display (Cmd+N) Placeholder')}
                />
                <ToolbarButton
                    icon={Save}
                    tooltip="Save (Cmd+S)"
                    onClick={() => alert('Save (Cmd+S) Placeholder')}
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

        {/* Simple CSS-only tooltip if desired, or just use native title for now as per instructions */}
    </button>
);

export default Toolbar;

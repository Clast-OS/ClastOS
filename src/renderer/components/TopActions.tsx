import React from 'react';
import { Save, Sparkles, Settings } from 'lucide-react';
import { useAppStore } from '../shared/stores/appStore';
import { useCanvasStore } from '../stores/canvasStore';

const TopActions: React.FC = () => {
    const currentView = useAppStore((s) => s.currentView);
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    const toggleAgentPanelOpen = useAppStore((s) => s.toggleAgentPanelOpen);

    const handleSave = async () => {
        try {
            await useCanvasStore.getState().saveCanvasesToDB();
        } catch (err) {
            console.error('[save] Canvas save failed', err);
        }
    };

    return (
        <div className="flex items-center gap-[4px]">
            <ActionButton icon={Save} tooltip="Save (Cmd+S)" onClick={handleSave} />
            <ActionButton icon={Sparkles} tooltip="AI Agent (Cmd+Space)" color="var(--color-agent)" onClick={toggleAgentPanelOpen} />
            <ActionButton icon={Settings} tooltip="Settings (Cmd+,)" onClick={() => setCurrentView(currentView === 'settings' ? 'home' : 'settings')} />
        </div>
    );
};

interface ActionButtonProps {
    icon: React.ElementType;
    tooltip: string;
    onClick: () => void;
    color?: string;
}

const ActionButton: React.FC<ActionButtonProps> = ({ icon: Icon, tooltip, onClick, color }) => (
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

export default TopActions;

import React, { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../shared/stores/projectStore';
import { useAuthStore } from '../stores/authStore';
import EPSGDropdown from '../components/EPSGDropdown';

const ProjectSettingsSection: React.FC = () => {
    const { activeProject, setActiveProject } = useProjectStore(useShallow((s) => ({ activeProject: s.activeProject, setActiveProject: s.setActiveProject })));
    const user = useAuthStore((s) => s.user);

    const [coordSystem, setCoordSystem] = useState(activeProject?.coordinate_system || 'EPSG:4326');
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        if (activeProject) {
            setCoordSystem(activeProject.coordinate_system);
        }
    }, [activeProject]);

    const handleSave = async () => {
        if (!activeProject || !user) return;

        try {
            setIsSaving(true);
            setMessage(null);

            const port = await window.electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/projects/settings`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project_id: activeProject.project_id,
                    user_id: user.user_id,
                    coordinate_system: coordSystem,
                }),
            });

            if (!res.ok) {
                const data = await res.json() as { detail?: string };
                throw new Error(data.detail || 'Failed to update settings');
            }

            setActiveProject({
                ...activeProject,
                coordinate_system: coordSystem,
            });

            setMessage({ text: 'Settings updated successfully', type: 'success' });
        } catch (err: unknown) {
            setMessage({ text: err instanceof Error ? err.message : 'Failed to update settings', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <section className="space-y-6">
            <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
                <span className="text-xl">📁</span>
                <h2 className="text-lg font-semibold text-white font-inter">Project</h2>
            </div>

            <div className="space-y-6 bg-[#161B22] border border-[#30363D] rounded-lg p-6 shadow-sm">
                <div className="max-w-md">
                    <EPSGDropdown
                        label="Coordinate System"
                        value={coordSystem}
                        onChange={setCoordSystem}
                    />
                </div>

                <div className="pt-4 flex items-center gap-4">
                    <button
                        onClick={handleSave}
                        disabled={isSaving || coordSystem === activeProject?.coordinate_system}
                        className={`px-4 py-2 rounded-[6px] text-sm font-medium transition-all shadow-lg ${coordSystem === activeProject?.coordinate_system
                            ? 'bg-[#21262D] text-[#484F58] cursor-not-allowed border border-[#30363D]'
                            : 'bg-[#3B82F6] hover:bg-[#2563EB] text-white shadow-[#3B82F6]/20'
                            }`}
                    >
                        {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>

                    {message && (
                        <span className={`text-sm ${message.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>
                            {message.text}
                        </span>
                    )}
                </div>
            </div>
        </section>
    );
};

export default ProjectSettingsSection;

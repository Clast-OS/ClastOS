import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../shared/stores/projectStore';
import { useAuthStore } from '../stores/authStore';
import { GeneralSettings } from './GeneralSettings';
import { UnitsSettings } from './UnitsSettings';
import { AdvancedSettings } from './AdvancedSettings';

const ProjectSettingsSection: React.FC = () => {
    const { activeProject, setActiveProject } = useProjectStore(useShallow((s) => ({ activeProject: s.activeProject, setActiveProject: s.setActiveProject })));
    const user = useAuthStore((s) => s.user);
    const [isSaving, setIsSaving] = useState(false);

    const handleSave = async (coordSystem: string) => {
        if (!activeProject || !user) return;
        setIsSaving(true);
        try {
            const port = await window.electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/projects/settings`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project_id: activeProject.project_id, user_id: user.user_id, coordinate_system: coordSystem }),
            });
            if (!res.ok) throw new Error((await res.json() as { detail?: string }).detail || 'Failed');
            setActiveProject({ ...activeProject, coordinate_system: coordSystem });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <section className="space-y-6">
            <div className="flex items-center gap-3 border-b border-borderColor pb-3">
                <span className="text-xl">📁</span>
                <h2 className="text-lg font-semibold text-white font-inter">Project</h2>
            </div>
            <GeneralSettings initialCoordSystem={activeProject?.coordinate_system || 'EPSG:4326'} isSaving={isSaving} activeProject={activeProject} user={user} onSave={handleSave} />
            <UnitsSettings />
            <AdvancedSettings />
        </section>
    );
};

export default ProjectSettingsSection;

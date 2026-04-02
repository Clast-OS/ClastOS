import React, { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../shared/stores/projectStore';
import { useAuthStore } from '../stores/authStore';
import EPSGDropdown from './EPSGDropdown';
import UnitSystemToggle from './UnitSystemToggle';
import ProjectFormFields from './ProjectFormFields';
import { useNewProjectForm } from './useNewProjectForm';

interface NewProjectPanelProps {
    onCancel: () => void;
    onSuccess: () => void;
}

const NewProjectPanel: React.FC<NewProjectPanelProps> = ({ onCancel, onSuccess }) => {
    const user = useAuthStore((s) => s.user);
    const { setActiveProject, setIsLoading } = useProjectStore(useShallow((s) => ({ setActiveProject: s.setActiveProject, setIsLoading: s.setIsLoading })));
    const { name, location, coordSystem, unitSystem, error, setName, setLocation, setCoordSystem, setUnitSystem, handleBrowse, handleCreate } = useNewProjectForm(user, setActiveProject, setIsLoading, onSuccess);

    useEffect(() => {
        const loadHomePath = async () => {
            const homePath = await window.electronAPI.storeGet('projectsHomePath');
            if (homePath) setLocation(homePath);
        };
        loadHomePath();
    }, [setLocation]);

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 animate-in fade-in duration-200">
            <div className="bg-[#161B22] border border-[#30363D] rounded-lg w-[480px] p-6 shadow-2xl space-y-6">
                <h2 className="text-xl font-semibold font-inter">New Project</h2>
                {error && <div className="text-red-400 text-sm bg-red-400/10 p-2 rounded border border-red-400/20">{error}</div>}
                <ProjectFormFields name={name} location={location} onNameChange={setName} onBrowse={handleBrowse} />
                <EPSGDropdown label="Coordinate System" value={coordSystem} onChange={setCoordSystem} />
                <UnitSystemToggle unitSystem={unitSystem} onChange={setUnitSystem} />
                <div className="flex gap-3 pt-2">
                    <button onClick={onCancel} className="flex-1 bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] rounded-[6px] py-2 text-sm font-medium transition-colors">Cancel</button>
                    <button onClick={handleCreate} className="flex-1 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-[6px] py-2 text-sm font-medium shadow-lg shadow-[#3B82F6]/20 transition-all active:scale-95">Create Project</button>
                </div>
            </div>
        </div>
    );
};

export default NewProjectPanel;

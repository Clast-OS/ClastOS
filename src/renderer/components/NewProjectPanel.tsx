import React, { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../shared/stores/projectStore';
import { useAuthStore } from '../stores/authStore';

import EPSGDropdown from './EPSGDropdown';

interface NewProjectPanelProps {
    onCancel: () => void;
    onSuccess: () => void;
}

const NewProjectPanel: React.FC<NewProjectPanelProps> = ({ onCancel, onSuccess }) => {
    const user = useAuthStore((s) => s.user);
    const { setActiveProject, setIsLoading } = useProjectStore(useShallow((s) => ({ setActiveProject: s.setActiveProject, setIsLoading: s.setIsLoading })));

    const [name, setName] = useState('');
    const [location, setLocation] = useState('');
    const [coordSystem, setCoordSystem] = useState('EPSG:4326');
    const [unitSystem, setUnitSystem] = useState<'ft' | 'm'>('ft');
    const [error, setError] = useState('');

    useEffect(() => {
        const loadHomePath = async () => {
            const homePath = await window.electronAPI.storeGet('projectsHomePath');
            if (homePath) setLocation(homePath);
        };
        loadHomePath();
    }, []);

    const handleBrowse = async () => {
        const path = await (window as any).electronAPI.openFolder();
        if (path) setLocation(path);
    };

    const handleCreate = async () => {
        if (!name || !location || !coordSystem) {
            setError('All fields are required');
            return;
        }

        if (!/^[a-zA-Z0-9-_]+$/.test(name)) {
            setError('Project name can only contain letters, numbers, hyphens and underscores');
            return;
        }

        try {
            setIsLoading(true);
            setError('');

            const port = await (window as any).electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/projects/create`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name,
                    location: `${location}/${name}`,
                    coordinate_system: coordSystem,
                    unit_system: unitSystem,
                    user_id: user?.user_id
                })
            });

            if (res.ok) {
                const data = await res.json();

                // Get fresh metadata to store in recent projects
                const metaRes = await fetch(`http://127.0.0.1:${port}/projects/metadata?path=${encodeURIComponent(`${location}/${name}`)}`);
                if (metaRes.ok) {
                    const meta = await metaRes.json();
                    const recent = await window.electronAPI.storeGet('recentProjects') || [];
                    const updated = [meta, ...recent.filter((p: any) => p.path !== meta.path)].slice(0, 5);
                    await window.electronAPI.storeSet('recentProjects', updated);
                }

                setActiveProject({
                    project_id: data.project_id,
                    project_name: name,
                    location: `${location}/${name}`,
                    coordinate_system: coordSystem,
                    unit_system: unitSystem
                });
                await window.electronAPI.storeSet('currentProjectPath', `${location}/${name}`);

                // Refresh browser for new project
                useProjectStore.getState().refreshProjectBrowser();
                onSuccess();
            } else {
                const err = await res.json();
                setError(err.detail || 'Error creating project');
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 animate-in fade-in duration-200">
            <div className="bg-[#161B22] border border-[#30363D] rounded-lg w-[480px] p-6 shadow-2xl space-y-6">
                <h2 className="text-xl font-semibold font-inter">New Project</h2>

                {error && <div className="text-red-400 text-sm bg-red-400/10 p-2 rounded border border-red-400/20">{error}</div>}

                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-sm text-[#94A3B8] font-inter">Project Name</label>
                        <input
                            className="w-full bg-[#0D1117] border border-[#30363D] rounded-[6px] px-3 py-2 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="my-exploration-project"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-sm text-[#94A3B8] font-inter">Location</label>
                        <div className="flex gap-2">
                            <input
                                className="flex-1 bg-[#0D1117] border border-[#30363D] rounded-[6px] px-3 py-2 text-sm focus:outline-none focus:border-[#3B82F6]"
                                value={location}
                                readOnly
                                placeholder="Select base directory..."
                            />
                            <button
                                onClick={handleBrowse}
                                className="bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] rounded-[6px] px-3 py-1 text-sm transition-colors"
                            >
                                Browse
                            </button>
                        </div>
                    </div>

                    <EPSGDropdown
                        label="Coordinate System"
                        value={coordSystem}
                        onChange={setCoordSystem}
                    />

                    <div className="space-y-1.5">
                        <label className="text-sm text-[#94A3B8] font-inter">Unit System</label>
                        <div className="flex bg-[#0D1117] rounded-[6px] p-1 border border-[#30363D]">
                            <button
                                onClick={() => setUnitSystem('ft')}
                                className={`flex-1 py-1 text-xs rounded-[4px] transition-all ${unitSystem === 'ft' ? 'bg-[#3B82F6] text-white shadow-sm' : 'text-[#94A3B8] hover:text-white'}`}
                            >
                                Feet
                            </button>
                            <button
                                onClick={() => setUnitSystem('m')}
                                className={`flex-1 py-1 text-xs rounded-[4px] transition-all ${unitSystem === 'm' ? 'bg-[#3B82F6] text-white shadow-sm' : 'text-[#94A3B8] hover:text-white'}`}
                            >
                                Meters
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex gap-3 pt-2">
                    <button
                        onClick={onCancel}
                        className="flex-1 bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] rounded-[6px] py-2 text-sm font-medium transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleCreate}
                        className="flex-1 bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-[6px] py-2 text-sm font-medium shadow-lg shadow-[#3B82F6]/20 transition-all active:scale-95"
                    >
                        Create Project
                    </button>
                </div>
            </div>
        </div>
    );
};

export default NewProjectPanel;

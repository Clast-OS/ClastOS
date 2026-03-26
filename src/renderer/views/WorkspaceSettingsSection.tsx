import React, { useEffect, useState } from 'react';
import { Folder } from 'lucide-react';

const WorkspaceSettingsSection: React.FC = () => {
    const [homePath, setHomePath] = useState('');
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        const loadSettings = async () => {
            const path = await window.electronAPI.storeGet('projectsHomePath');
            if (path) setHomePath(path);
        };

        void loadSettings();
    }, []);

    const handleChangeHomePath = async () => {
        const path = await window.electronAPI.openFolder();
        if (path) {
            await window.electronAPI.storeSet('projectsHomePath', path);
            setHomePath(path);
            setMessage({ text: 'Workspace home updated', type: 'success' });
        }
    };

    const handleClearRecent = async () => {
        if (confirm('Are you sure you want to clear the recent projects list?')) {
            await window.electronAPI.storeDelete('recentProjects');
            setMessage({ text: 'Recent projects list cleared', type: 'success' });
        }
    };

    return (
        <section className="space-y-6">
            <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
                <Folder className="w-5 h-5 text-[#3B82F6]" />
                <h2 className="text-lg font-semibold text-white font-inter">Workspace</h2>
            </div>

            <div className="space-y-6 bg-[#161B22] border border-[#30363D] rounded-lg p-6 shadow-sm">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-[#c9d1d9]">Projects Home Folder</label>
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                value={homePath}
                                readOnly
                                className="flex-1 bg-[#0D1117] border border-[#30363D] rounded-lg px-4 py-2 text-sm text-[#F0F4F8] outline-none"
                            />
                            <button
                                onClick={handleChangeHomePath}
                                className="px-4 py-2 bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] rounded-lg text-sm font-medium text-[#c9d1d9] transition-colors"
                            >
                                Change
                            </button>
                        </div>
                        <p className="text-[#8B949E] text-[11px] italic">
                            This folder is scanned for ClastOS projects on startup.
                        </p>
                    </div>

                    <div className="pt-4 border-t border-[#30363D]/50">
                        <button
                            onClick={handleClearRecent}
                            className="px-4 py-2 bg-[#161B22] hover:bg-[#EF4444]/10 border border-[#30363D] hover:border-[#EF4444]/50 rounded-lg text-sm font-medium text-[#EF4444] transition-all"
                        >
                            Clear Recent Projects
                        </button>
                    </div>
                </div>
            </div>

            {message && (
                <span className={`text-sm ${message.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>
                    {message.text}
                </span>
            )}
        </section>
    );
};

export default WorkspaceSettingsSection;

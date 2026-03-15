import { useState } from 'react';
import { HardDrive, Info } from 'lucide-react';

interface ProjectsHomeSetupProps {
    onComplete: (path: string) => void;
}

export default function ProjectsHomeSetup({ onComplete }: ProjectsHomeSetupProps) {
    const [path, setPath] = useState('');
    const [error, setError] = useState<string | null>(null);

    const handleBrowse = async () => {
        const selectedPath = await window.electronAPI.openFolder();
        if (selectedPath) {
            setPath(selectedPath);
            setError(null);
        }
    };

    const handleConfirm = () => {
        if (!path) {
            setError('Please select a folder');
            return;
        }
        onComplete(path);
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-[#161B22] border border-[#30363D] rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="p-6 space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-[#3B82F6]/10 rounded-lg">
                            <HardDrive className="w-6 h-6 text-[#3B82F6]" />
                        </div>
                        <h2 className="text-xl font-bold text-[#F0F4F8]">Project Workspace</h2>
                    </div>

                    <div className="space-y-4">
                        <p className="text-[#94A3B8] text-sm leading-relaxed">
                            Where should ClastOS store your projects?
                            Choose a folder on your computer where all ClastOS projects will be created.
                        </p>

                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    value={path}
                                    readOnly
                                    placeholder="No folder selected"
                                    className="flex-1 bg-[#0D1117] border border-[#30363D] rounded-lg px-4 py-2.5 text-sm text-[#F0F4F8] outline-none focus:border-[#3B82F6] transition-colors"
                                />
                                <button
                                    onClick={handleBrowse}
                                    className="px-4 py-2.5 bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] rounded-lg text-sm font-medium text-[#c9d1d9] transition-colors"
                                >
                                    Browse
                                </button>
                            </div>
                            {error && <p className="text-[#EF4444] text-xs px-1">{error}</p>}
                        </div>

                        <div className="flex items-start gap-2 p-3 bg-[#3B82F6]/5 border border-[#3B82F6]/10 rounded-lg">
                            <Info className="w-4 h-4 text-[#3B82F6] mt-0.5 flex-shrink-0" />
                            <p className="text-[#94A3B8] text-[11px] leading-normal italic">
                                Note: You can change this location later in the Workspace settings.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="px-6 py-4 bg-[#0D1117] flex justify-end">
                    <button
                        onClick={handleConfirm}
                        className="px-6 py-2 bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-50 disabled:hover:bg-[#3B82F6] text-white rounded-lg text-sm font-semibold transition-all shadow-lg shadow-blue-500/10"
                    >
                        Set Workspace
                    </button>
                </div>
            </div>
        </div>
    );
}

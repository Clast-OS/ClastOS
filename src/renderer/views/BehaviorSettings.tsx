import React from 'react';

interface BehaviorSettingsProps {
    homePath: string;
    onHomePathChange: () => void;
    onClearRecent: () => void;
}

export const BehaviorSettings: React.FC<BehaviorSettingsProps> = ({ homePath, onHomePathChange, onClearRecent }) => (
    <div className="bg-[#161B22] border border-[#30363D] rounded-lg p-6 shadow-sm space-y-6">
        <div className="space-y-4">
            <div className="space-y-2">
                <label className="text-sm font-medium text-[#c9d1d9]">Projects Home Folder</label>
                <div className="flex items-center gap-2">
                    <input type="text" value={homePath} readOnly className="flex-1 bg-[#0D1117] border border-[#30363D] rounded-lg px-4 py-2 text-sm text-[#F0F4F8] outline-none" />
                    <button onClick={onHomePathChange} className="px-4 py-2 bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] rounded-lg text-sm font-medium text-[#c9d1d9] transition-colors">Change</button>
                </div>
                <p className="text-[#8B949E] text-[11px] italic">This folder is scanned for ClastOS projects on startup.</p>
            </div>
            <div className="pt-4 border-t border-[#30363D]/50">
                <button onClick={onClearRecent} className="px-4 py-2 bg-[#161B22] hover:bg-[#EF4444]/10 border border-[#30363D] hover:border-[#EF4444]/50 rounded-lg text-sm font-medium text-[#EF4444] transition-all">Clear Recent Projects</button>
            </div>
        </div>
    </div>
);

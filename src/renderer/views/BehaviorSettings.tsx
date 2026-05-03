import React from 'react';

interface BehaviorSettingsProps {
    homePath: string;
    onHomePathChange: () => void;
    onClearRecent: () => void;
}

export const BehaviorSettings: React.FC<BehaviorSettingsProps> = ({ homePath, onHomePathChange, onClearRecent }) => (
    <div className="bg-surface border border-borderColor rounded-lg p-6 shadow-sm space-y-6">
        <div className="space-y-4">
            <div className="space-y-2">
                <label className="text-sm font-medium text-[#c9d1d9]">Projects Home Folder</label>
                <div className="flex items-center gap-2">
                    <input type="text" value={homePath} readOnly className="flex-1 bg-base border border-borderColor rounded-lg px-4 py-2 text-sm text-text-primary outline-none" />
                    <button onClick={onHomePathChange} className="px-4 py-2 bg-elevated hover:bg-borderColor border border-borderColor rounded-lg text-sm font-medium text-[#c9d1d9] transition-colors">Change</button>
                </div>
                <p className="text-[#8B949E] text-[11px] italic">This folder is scanned for ClastOS projects on startup.</p>
            </div>
            <div className="pt-4 border-t border-borderColor/50">
                <button onClick={onClearRecent} className="px-4 py-2 bg-surface hover:bg-error/10 border border-borderColor hover:border-error/50 rounded-lg text-sm font-medium text-error transition-all">Clear Recent Projects</button>
            </div>
        </div>
    </div>
);

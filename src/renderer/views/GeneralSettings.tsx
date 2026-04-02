import React, { useEffect, useState } from 'react';
import EPSGDropdown from '../components/EPSGDropdown';

interface GeneralSettingsProps {
    initialCoordSystem: string;
    isSaving: boolean;
    activeProject: any;
    user: any;
    onSave: (coordSystem: string) => Promise<void>;
}

export const GeneralSettings: React.FC<GeneralSettingsProps> = ({
    initialCoordSystem, isSaving, activeProject, onSave
}) => {
    const [coordSystem, setCoordSystem] = useState(initialCoordSystem);
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    useEffect(() => { setCoordSystem(initialCoordSystem); }, [initialCoordSystem]);

    const handleSave = async () => {
        try {
            setMessage(null);
            await onSave(coordSystem);
            setMessage({ text: 'Settings updated successfully', type: 'success' });
        } catch (err: any) {
            setMessage({ text: err.message || 'Failed to update', type: 'error' });
        }
    };

    return (
        <div className="space-y-6 bg-[#161B22] border border-[#30363D] rounded-lg p-6 shadow-sm">
            <div className="max-w-md">
                <EPSGDropdown label="Coordinate System" value={coordSystem} onChange={setCoordSystem} />
            </div>
            <div className="pt-4 flex items-center gap-4">
                <button
                    onClick={handleSave}
                    disabled={isSaving || coordSystem === activeProject?.coordinate_system}
                    className={`px-4 py-2 rounded-[6px] text-sm font-medium transition-all shadow-lg ${
                        coordSystem === activeProject?.coordinate_system
                        ? 'bg-[#21262D] text-[#484F58] cursor-not-allowed border border-[#30363D]'
                        : 'bg-[#3B82F6] hover:bg-[#2563EB] text-white shadow-[#3B82F6]/20'
                    }`}
                >
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
                {message && <span className={`text-sm ${message.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>{message.text}</span>}
            </div>
        </div>
    );
};

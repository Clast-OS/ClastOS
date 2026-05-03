import React, { useEffect, useState } from 'react';
import EPSGDropdown from '../components/EPSGDropdown';
import { ThemeSelector } from '../components/ThemeSelector';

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
        <div className="space-y-6">
            <div className="bg-surface border border-borderColor rounded-lg p-6 shadow-sm">
                <h3 className="text-sm font-semibold text-text-primary mb-4">Theme</h3>
                <ThemeSelector />
            </div>
            <div className="bg-surface border border-borderColor rounded-lg p-6 shadow-sm">
                <h3 className="text-sm font-semibold text-text-primary mb-4">Projection</h3>
                <div className="max-w-md">
                    <EPSGDropdown label="Coordinate System" value={coordSystem} onChange={setCoordSystem} />
                </div>
                <div className="pt-4 flex items-center gap-4">
                    <button
                        onClick={handleSave}
                        disabled={isSaving || coordSystem === activeProject?.coordinate_system}
                        className={`px-4 py-2 rounded-[6px] text-sm font-medium transition-all shadow-lg ${
                            coordSystem === activeProject?.coordinate_system
                            ? 'bg-elevated text-text-disabled cursor-not-allowed border border-borderColor'
                            : 'bg-accentColor hover:bg-accent-hover text-white'
                        }`}
                    >
                        {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                    {message && (
                        <span className={`text-sm ${message.type === 'success' ? 'text-success' : 'text-error'}`}>
                            {message.text}
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
};
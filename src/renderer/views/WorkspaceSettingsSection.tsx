import React, { useEffect, useState } from 'react';
import { Folder } from 'lucide-react';
import { ThemeSettings } from './ThemeSettings';
import { BehaviorSettings } from './BehaviorSettings';
import { DevSettings } from './DevSettings';

const WorkspaceSettingsSection: React.FC = () => {
    const [homePath, setHomePath] = useState('');
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        (async () => {
            const path = await window.electronAPI.storeGet('projectsHomePath');
            if (path) setHomePath(path);
        })();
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
        if (window.confirm('Clear recent projects list?')) {
            await window.electronAPI.storeDelete('recentProjects');
            setMessage({ text: 'Recent projects cleared', type: 'success' });
        }
    };

    return (
        <section className="space-y-6">
            <div className="flex items-center gap-3 border-b border-borderColor pb-3">
                <Folder className="w-5 h-5 text-accentColor" />
                <h2 className="text-lg font-semibold text-white font-inter">Workspace</h2>
            </div>
            <ThemeSettings />
            <BehaviorSettings homePath={homePath} onHomePathChange={handleChangeHomePath} onClearRecent={handleClearRecent} />
            <DevSettings />
            {message && <span className={`text-sm ${message.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>{message.text}</span>}
        </section>
    );
};

export default WorkspaceSettingsSection;

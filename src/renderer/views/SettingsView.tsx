import React from 'react';
import { ModelProvidersSection } from '../features/agent/components/ModelProvidersSection';
import { UserNodesSection } from '../features/user-nodes/UserNodesSection';
import ProjectSettingsSection from './ProjectSettingsSection';
import WorkspaceSettingsSection from './WorkspaceSettingsSection';
import DeveloperSettingsSection from './DeveloperSettingsSection';

const SettingsView: React.FC = () => {
    return (
        <div className="h-full overflow-y-auto p-12 bg-[#0F1117] animate-in fade-in duration-300">
            <div className="max-w-2xl mx-auto space-y-12">
                <div className="space-y-2">
                    <h1 className="text-3xl font-bold text-white font-inter">Settings</h1>
                    <p className="text-[#94A3B8]">Manage your project and application preferences.</p>
                </div>

                <ProjectSettingsSection />

                <WorkspaceSettingsSection />

                <ModelProvidersSection />

                <UserNodesSection />

                <section className="space-y-6 opacity-50">
                    <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
                        <span className="text-xl">👤</span>
                        <h2 className="text-lg font-semibold text-white font-inter">User Profile</h2>
                    </div>
                    <p className="text-sm text-[#94A3B8] italic">Coming soon...</p>
                </section>

                <DeveloperSettingsSection />
            </div>
        </div>
    );
};

export default SettingsView;

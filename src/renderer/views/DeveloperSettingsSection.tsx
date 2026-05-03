import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../shared/stores/projectStore';
import DevCurveDefaultsPanel from './DevCurveDefaultsPanel';
import DevAutoLayoutPanel from './DevAutoLayoutPanel';
import DevPwlsSyncPanel from './DevPwlsSyncPanel';
import type { WellSummary } from './projectSettingsTypes';

const DeveloperSettingsSection: React.FC = () => {
    const { activeProject, wells } = useProjectStore(useShallow((s) => ({ activeProject: s.activeProject, wells: s.wells })));
    const wellList = wells as WellSummary[];

    const [developerOpen, setDeveloperOpen] = useState(false);

    return (
        <section className="space-y-4">
            <button
                type="button"
                onClick={() => setDeveloperOpen((isOpen) => !isOpen)}
                className="w-full flex items-center justify-between px-5 py-4 bg-base border border-borderColor rounded-[6px] hover:border-accentColor transition-colors"
            >
                <div className="flex items-center gap-3">
                    {developerOpen ? <ChevronDown className="w-4 h-4 text-text-secondary" /> : <ChevronRight className="w-4 h-4 text-text-secondary" />}
                    <span className="text-base font-semibold text-white font-inter">Developer</span>
                    <span className="px-2 py-0.5 text-[10px] leading-none font-semibold text-white bg-agent rounded-[4px]">DEV</span>
                </div>
                <span className="text-[11px] text-text-muted font-jetbrains">{developerOpen ? 'Expanded' : 'Collapsed'}</span>
            </button>

            {developerOpen && (
                <div className="space-y-4 bg-base border border-borderColor rounded-[6px] p-4">
                    <DevCurveDefaultsPanel />

                    {activeProject && wellList.length > 0 && (
                        <DevAutoLayoutPanel />
                    )}

                    <DevPwlsSyncPanel />
                </div>
            )}
        </section>
    );
};

export default DeveloperSettingsSection;

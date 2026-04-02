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
                className="w-full flex items-center justify-between px-5 py-4 bg-[#0D1117] border border-[#2D3748] rounded-[6px] hover:border-[#3B82F6] transition-colors"
            >
                <div className="flex items-center gap-3">
                    {developerOpen ? <ChevronDown className="w-4 h-4 text-[#94A3B8]" /> : <ChevronRight className="w-4 h-4 text-[#94A3B8]" />}
                    <span className="text-base font-semibold text-white font-inter">Developer</span>
                    <span className="px-2 py-0.5 text-[10px] leading-none font-semibold text-white bg-[#7C3AED] rounded-[4px]">DEV</span>
                </div>
                <span className="text-[11px] text-[#64748B] font-jetbrains">{developerOpen ? 'Expanded' : 'Collapsed'}</span>
            </button>

            {developerOpen && (
                <div className="space-y-4 bg-[#0D1117] border border-[#2D3748] rounded-[6px] p-4">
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

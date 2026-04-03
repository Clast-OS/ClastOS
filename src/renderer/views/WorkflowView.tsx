import React from 'react';
import { usePlotInstance } from '../hooks/usePlotInstance';
import type { PlotComponentProps } from '../plots/types';

const WorkflowView: React.FC<PlotComponentProps> = (props) => {
    usePlotInstance(props, 'workflow');

    return (
        <div className="flex-1 h-full bg-[#0D1117] flex items-center justify-center p-8">
            <div className="max-w-md text-center space-y-4">
                <h2 className="text-lg font-semibold text-[#F0F4F8]">Workflows</h2>
                <p className="text-sm text-[#64748B] leading-relaxed">
                    Automated processing pipelines and multi-well workflows are coming in Phase 2.
                </p>
                <div className="pt-4">
                    <span className="px-3 py-1 bg-[#1E2530] border border-[#30363D] text-[10px] text-[#94A3B8] font-jetbrains uppercase tracking-widest rounded-full">
                        Phase 2 Roadmap
                    </span>
                </div>
            </div>
        </div>
    );
};

export default WorkflowView;

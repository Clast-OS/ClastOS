import React, { useEffect } from 'react';
import { getNodeRegistry } from '../features/workflow/registry';

const WorkflowView: React.FC = () => {
    useEffect(() => {
        // Log registered nodes to verify auto-discovery
        console.log("Registered Workflow Nodes:");
        console.log(getNodeRegistry());
    }, []);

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

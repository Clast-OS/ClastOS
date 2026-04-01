import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Loader2, CheckCircle2 } from 'lucide-react';
import { useLoadingStore } from '../store/loadingStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { useCommitEffect } from '../hooks/useCommitEffect';

export const CommittedState: React.FC = () => {
    const { state, files, progress, steps, setProgress, addStep, reset, detectedDepthUnit, formationColumn, depthColumn, formationTopsWellId, dataStartRow } = useLoadingStore(useShallow((s) => ({
        state: s.state, files: s.files, progress: s.progress, steps: s.steps,
        setProgress: s.setProgress, addStep: s.addStep, reset: s.reset,
        detectedDepthUnit: s.detectedDepthUnit, formationColumn: s.formationColumn,
        depthColumn: s.depthColumn, formationTopsWellId: s.formationTopsWellId, dataStartRow: s.dataStartRow,
    })));
    const activeProject = useProjectStore((s) => s.activeProject);

    const { isComplete } = useCommitEffect({ state, files, formationColumn, depthColumn, formationTopsWellId, dataStartRow, detectedDepthUnit, activeProject, setProgress, addStep, reset });

    return (
        <div className="h-full flex items-center justify-center">
            <div className="w-full max-w-xl space-y-8">
                <div className="space-y-4">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-[#94A3B8] font-medium flex items-center gap-2">
                            {isComplete ? (
                                <><CheckCircle2 size={16} className="text-green-500" /><span className="text-white">Loading complete</span></>
                            ) : (
                                <><Loader2 size={16} className="animate-spin text-blue-500" /><span>Writing curve data to project database...</span></>
                            )}
                        </span>
                        <span className={`font-bold font-mono ${isComplete ? 'text-green-500' : 'text-blue-400'}`}>{Math.round(progress)}%</span>
                    </div>
                    <div className="h-2 bg-[#21262D] rounded-full overflow-hidden border border-[#30363D]">
                        <div className={`h-full transition-all duration-300 ease-out ${isComplete ? 'bg-green-500 shadow-[0_0_15px_rgba(34,197,94,0.4)]' : 'bg-blue-500'}`} style={{ width: `${progress}%` }} />
                    </div>
                </div>

                <div className="bg-[#161B22] border border-[#30363D] rounded-lg p-5 max-h-[160px] overflow-y-auto font-mono text-xs space-y-2 custom-scrollbar shadow-inner">
                    <div className="flex items-center space-x-2 text-[#64748B] mb-2 border-b border-[#30363D] pb-2 uppercase tracking-widest text-[10px]">Commit Log</div>
                    <div className="space-y-1.5">
                        {steps.map((step, i) => {
                            const isError = step.startsWith('Failed:');
                            return (
                                <div key={i} className={`flex items-start space-x-2 ${isError ? 'text-red-400 font-semibold' : 'text-[#94A3B8]'}`}>
                                    <span className={isError ? 'text-red-500' : isComplete && i === steps.length - 1 ? 'text-green-500' : 'text-blue-500/50'}>{isError ? '✕' : '›'}</span>
                                    <span className="flex-1">{step}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {isComplete && (
                    <div className="text-center animate-in fade-in zoom-in duration-300">
                        <p className="text-[#64748B] text-sm italic">Finalizing project index and returning home...</p>
                    </div>
                )}
            </div>
        </div>
    );
};

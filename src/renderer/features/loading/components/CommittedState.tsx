import React, { useEffect, useState, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../store/loadingStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { Loader2, CheckCircle2 } from 'lucide-react';

export const CommittedState: React.FC = () => {
    const { state, files, progress, steps, setProgress, addStep, reset, detectedDepthUnit } = useLoadingStore(useShallow((s) => ({ state: s.state, files: s.files, progress: s.progress, steps: s.steps, setProgress: s.setProgress, addStep: s.addStep, reset: s.reset, detectedDepthUnit: s.detectedDepthUnit })));
    const { formationColumn, depthColumn, formationTopsWellId, dataStartRow } = useLoadingStore(useShallow((s) => ({ formationColumn: s.formationColumn, depthColumn: s.depthColumn, formationTopsWellId: s.formationTopsWellId, dataStartRow: s.dataStartRow })));
    const activeProject = useProjectStore((s) => s.activeProject);
    
    console.log('[COMMITTED] formationColumn:', formationColumn, 'depthColumn:', depthColumn);
    const [port, setPort] = useState<number | null>(null);
    const [isComplete, setIsComplete] = useState(false);
    const hasStartedRef = useRef(false);

    useEffect(() => {
        window.electronAPI.getBackendPort().then((p) => {
            if (p && p > 0) {
                console.log('[COMMIT] Rediscovered Backend Port:', p);
                setPort(p);
            } else {
                console.warn('[COMMIT] Backend port not discovered by Electron, falling back to 8000');
                setPort(8000);
            }
        }).catch(err => {
            console.error('[COMMIT] Error getting port:', err);
            setPort(8000);
        });
    }, []);

    useEffect(() => {
        if (!port || hasStartedRef.current || state !== 'COMMITTED') return;
        hasStartedRef.current = true;

        const performCommit = async () => {
            try {
                setProgress(25);
                addStep('Initializing database commit...');

                const file = files[0];
                if (!file || !file.vaultPath) {
                    throw new Error('No vaulted file found. Try dropping the file again.');
                }

                const url = `http://127.0.0.1:${port}/load/commit`;
    const projectUnit = activeProject?.unit_system ?? 'm';
    const payload = {
      project_path: activeProject?.location,
      vault_file_path: file.vaultPath,
      filename: file.name,
      formation_column: formationColumn || undefined,
      depth_column: depthColumn || undefined,
      well_id: formationTopsWellId || undefined,
      data_start_row: dataStartRow,
      depth_unit: detectedDepthUnit ?? projectUnit,
      project_unit: projectUnit,
    };
                
                console.log('[COMMIT] Sending payload:', JSON.stringify(payload, null, 2));

                setProgress(50);
                addStep('Writing curve data...');

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 300000); // 5 min timeout

                const response = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: controller.signal
                });
                clearTimeout(timeoutId);

                if (!response.ok) {
                    const errorText = await response.text();
                    throw new Error(errorText || 'Commit failed');
                }

                setProgress(100);
                setIsComplete(true);

                // Refresh Sidebar and Close Panel Immediately
                useProjectStore.getState().refreshProjectBrowser();
                reset(); // Close the loading panel instantly

            } catch (err: any) {
                console.error('[COMMIT] Error:', err);
                let msg = err.message || 'Unknown error';
                if (err.name === 'AbortError') msg = 'Request timed out';
                addStep(`Failed: ${msg}`);
                setIsComplete(false);
            }
        };

        performCommit();
    }, [port, state]);

    return (
        <div className="h-full flex items-center justify-center">
            <div className="w-full max-w-xl space-y-8">
                <div className="space-y-4">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-[#94A3B8] font-medium flex items-center gap-2">
                            {isComplete ? (
                                <>
                                    <CheckCircle2 size={16} className="text-green-500" />
                                    <span className="text-white">Loading complete</span>
                                </>
                            ) : (
                                <>
                                    <Loader2 size={16} className="animate-spin text-blue-500" />
                                    <span>Writing curve data to project database...</span>
                                </>
                            )}
                        </span>
                        <span className={`font-bold font-mono ${isComplete ? 'text-green-500' : 'text-blue-400'}`}>
                            {Math.round(progress)}%
                        </span>
                    </div>
                    <div className="h-2 bg-[#21262D] rounded-full overflow-hidden border border-[#30363D]">
                        <div
                            className={`h-full transition-all duration-300 ease-out ${isComplete ? 'bg-green-500 shadow-[0_0_15px_rgba(34,197,94,0.4)]' : 'bg-blue-500'}`}
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                </div>

                <div className="bg-[#161B22] border border-[#30363D] rounded-lg p-5 max-h-[160px] overflow-y-auto font-mono text-xs space-y-2 custom-scrollbar shadow-inner">
                    <div className="flex items-center space-x-2 text-[#64748B] mb-2 border-b border-[#30363D] pb-2 uppercase tracking-widest text-[10px]">
                        Commit Log
                    </div>
                    <div className="space-y-1.5">
                        {steps.map((step, i) => {
                            const isError = step.startsWith('Failed:');
                            return (
                                <div key={i} className={`flex items-start space-x-2 ${isError ? 'text-red-400 font-semibold' : 'text-[#94A3B8]'}`}>
                                    <span className={isError ? 'text-red-500' : isComplete && i === steps.length - 1 ? 'text-green-500' : 'text-blue-500/50'}>
                                        {isError ? '✕' : '›'}
                                    </span>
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

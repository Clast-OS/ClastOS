import React, { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../../stores/loadingStore';
import { CheckCircle2, AlertTriangle, PartyPopper } from 'lucide-react';

export const IndexedState: React.FC = () => {
    const { files, reset } = useLoadingStore(useShallow((s) => ({ files: s.files, reset: s.reset })));
    const [countdown, setCountdown] = useState(5);
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        if (paused) return;
        if (countdown === 0) {
            reset();
            return;
        }
        const timer = setTimeout(() => setCountdown(c => c - 1), 1000);
        return () => clearTimeout(timer);
    }, [countdown, paused, reset]);

    const totalCurves = files.reduce((acc, f) => acc + (f.analysis?.parser_result.curves.length || 0), 0);

    return (
        <div className="max-w-xl mx-auto space-y-6 py-4 flex flex-col items-center text-center">
            <div className="bg-green-500/10 p-4 rounded-full">
                <PartyPopper size={48} className="text-green-500 animate-bounce" />
            </div>

            <div className="space-y-1">
                <h4 className="text-xl font-bold text-white">Loading Complete</h4>
                <p className="text-sm text-gray-400 font-mono">INDEX REBUILT SUCCESSFULLY</p>
            </div>

            <div className="grid grid-cols-2 gap-4 w-full">
                <div className="bg-[#1E2530] p-4 rounded-md border border-[#30363D]">
                    <p className="text-2xl font-bold text-white">{files.length}</p>
                    <p className="text-[10px] text-gray-500 uppercase tracking-widest">Wells Added</p>
                </div>
                <div className="bg-[#1E2530] p-4 rounded-md border border-[#30363D]">
                    <p className="text-2xl font-bold text-white">{totalCurves}</p>
                    <p className="text-[10px] text-gray-500 uppercase tracking-widest">Curves Indexed</p>
                </div>
            </div>

            <div className="flex items-center space-x-6 text-xs font-medium">
                <div className="flex items-center space-x-2 text-yellow-500">
                    <AlertTriangle size={14} />
                    <span>Suspect values identified</span>
                </div>
                <div className="flex items-center space-x-2 text-green-500">
                    <CheckCircle2 size={14} />
                    <span>Audit log written</span>
                </div>
            </div>

            <div className="pt-4 flex items-center space-x-4">
                <button
                    onClick={reset}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-2 rounded-md font-semibold transition-all"
                >
                    Done
                </button>
                <button
                    onClick={() => setPaused(true)}
                    className="text-xs text-gray-500 hover:text-white transition-colors"
                >
                    {paused ? 'Resume auto-close' : `Closing in ${countdown}... (Keep open)`}
                </button>
            </div>
        </div>
    );
};

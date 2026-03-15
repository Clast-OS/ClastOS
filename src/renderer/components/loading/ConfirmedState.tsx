import React from 'react';
import { useLoadingStore } from '../../stores/loadingStore';
import { Check } from 'lucide-react';

export const ConfirmedState: React.FC = () => {
    const { files, setState } = useLoadingStore();

    const handleLoad = () => {
        // We no longer need jobId for the commit as we use the vault path directly.
        setState('COMMITTED');
        // CommittedState will handle the actual fetch to /load/commit
    };

    return (
        <div className="max-w-2xl mx-auto flex flex-col items-center text-center space-y-6 py-4">
            <div className="space-y-2">
                <h4 className="text-xl font-semibold text-white">Ready to Load</h4>
                <p className="text-sm text-gray-400">Everything looks good. Confirm your load below.</p>
            </div>

            <div className="bg-[#1E2530] w-full p-6 rounded-md border border-[#30363D] text-left space-y-4">
                <p className="text-sm text-gray-300">Will be added to <span className="font-bold text-white tracking-widest uppercase">PROJECT HOME</span>:</p>
                <ul className="space-y-3">
                    {files.map((file, i) => (
                        <li key={i} className="flex items-start space-x-3">
                            <div className="bg-green-500/10 p-1 rounded-full">
                                <Check size={14} className="text-green-500" />
                            </div>
                            <div>
                                <p className="text-sm text-white font-medium">Well: {file.analysis?.parser_result.well_metadata.WELL || file.name}</p>
                                <p className="text-xs text-gray-500">
                                    {file.analysis?.parser_result.curves.length} curves, {file.analysis?.parser_result.curves[0]?.data.values.length} data points
                                </p>
                            </div>
                        </li>
                    ))}
                </ul>
                <div className="pt-4 border-t border-[#30363D] text-xs text-gray-500">
                    <p>Original files are preserved in the immutable vault.</p>
                </div>
            </div>

            <div className="flex items-center space-x-4 w-full">
                <button
                    onClick={handleLoad}
                    className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-md shadow-lg transition-all"
                >
                    Load Now
                </button>
                <button
                    onClick={() => setState('ANALYZED')}
                    className="px-8 bg-[#2D3748] hover:bg-[#3D4859] text-gray-300 font-medium py-3 rounded-md transition-all"
                >
                    Back
                </button>
            </div>
        </div>
    );
};

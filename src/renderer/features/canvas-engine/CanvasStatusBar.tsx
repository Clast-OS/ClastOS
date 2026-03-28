import React from 'react';

interface CanvasStatusBarProps {
    loading: boolean;
    error: string | null;
    cursorDepth: number | null;
}

const CanvasStatusBar: React.FC<CanvasStatusBarProps> = ({ loading, error, cursorDepth }) => {
    if (!loading && !error && cursorDepth === null) return null;

    return (
        <div className="absolute inset-x-0 top-0 px-4 py-3 pointer-events-none flex items-start justify-between">
            <div className="space-y-2">
                {loading && (
                    <div className="bg-[#161B22]/80 backdrop-blur-sm border border-[#1E2530] rounded-[6px] px-3 py-1.5 inline-flex items-center gap-2">
                        <div className="w-3 h-3 border-2 border-[#3B82F6] border-t-transparent rounded-full animate-spin" />
                        <span className="text-[11px] text-[#94A3B8] font-inter">Syncing Well Canvas...</span>
                    </div>
                )}
                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-[6px] px-3 py-1.5 text-[11px] font-inter inline-block">
                        {error}
                    </div>
                )}
            </div>
            {cursorDepth !== null && (
                <div className="bg-[#161B22]/80 backdrop-blur-sm border border-[#1E2530] rounded-[6px] px-3 py-1.5 text-[11px] text-[#E5E7EB] font-jetbrains">
                    Depth: {cursorDepth.toFixed(2)}
                </div>
            )}
        </div>
    );
};

export default CanvasStatusBar;

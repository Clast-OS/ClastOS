import React from 'react';
import { useCanvasStore } from '../../stores/canvasStore';
import type { Track } from './models';

interface ZoneCreationSectionProps {
    track: Track;
}

const ZoneCreationSection: React.FC<ZoneCreationSectionProps> = ({ track }) => {
    const activeTrackId = useCanvasStore((s) => s.zoneCreationTrackId);
    const exitPromptTrackId = useCanvasStore((s) => s.zoneCreationExitPromptTrackId);
    const finalizeZoneCreation = useCanvasStore((s) => s.finalizeZoneCreation);
    const setZoneCreationExitPromptTrackId = useCanvasStore((s) => s.setZoneCreationExitPromptTrackId);

    if (activeTrackId !== track.trackId) return null;

    const showExitPrompt = exitPromptTrackId === track.trackId;

    return (
        <section className="space-y-3 p-3 rounded-[6px] border border-blue-500/30 bg-blue-500/5">
            <div className="text-[12px] font-medium text-white flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                Zone Creation Mode Active
            </div>
            <div className="text-[11px] text-slate-400">
                {showExitPrompt
                    ? 'Choose how to finish this zonation before leaving zone creation mode.'
                    : 'Press Esc to finish zone creation and choose how empty depth intervals should be handled.'}
            </div>
            {showExitPrompt && (
                <div className="flex flex-col gap-2">
                    <button
                        type="button"
                        className="w-full px-3 py-2 rounded-[6px] bg-blue-600 hover:bg-blue-500 text-[11px] text-white font-medium transition-colors"
                        onClick={() => void finalizeZoneCreation(true)}
                    >
                        Fill Gaps
                    </button>
                    <button
                        type="button"
                        className="w-full px-3 py-2 rounded-[6px] border border-borderColor hover:bg-borderColor text-[11px] text-white font-medium transition-colors"
                        onClick={() => void finalizeZoneCreation(false)}
                    >
                        Keep Gaps
                    </button>
                    <button
                        type="button"
                        className="w-full px-3 py-2 rounded-[6px] border border-text-disabled hover:bg-elevated text-[11px] text-white font-medium transition-colors"
                        onClick={() => setZoneCreationExitPromptTrackId(null)}
                    >
                        Cancel
                    </button>
                </div>
            )}
        </section>
    );
};

export default ZoneCreationSection;

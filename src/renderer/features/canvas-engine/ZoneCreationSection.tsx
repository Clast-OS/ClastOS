import React from 'react';
import { useCanvasStore } from '../../stores/canvasStore';
import type { Track } from './models';

interface ZoneCreationSectionProps {
    track: Track;
}

const ZoneCreationSection: React.FC<ZoneCreationSectionProps> = ({ track }) => {
    const activeTrackId = useCanvasStore((s) => s.zoneCreationTrackId);
    const finalizeZoneCreation = useCanvasStore((s) => s.finalizeZoneCreation);

    if (activeTrackId !== track.trackId) return null;

    return (
        <section className="space-y-3 p-3 rounded-[6px] border border-blue-500/30 bg-blue-500/5">
            <div className="text-[12px] font-medium text-white flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                Zone Creation Mode Active
            </div>
            <div className="text-[11px] text-slate-400">
                Choose whether the empty depth intervals stay blank or become zones.
            </div>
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
                    className="w-full px-3 py-2 rounded-[6px] border border-[#2D3748] hover:bg-[#2D3748] text-[11px] text-white font-medium transition-colors"
                    onClick={() => void finalizeZoneCreation(false)}
                >
                    Keep Discontinuous
                </button>
            </div>
        </section>
    );
};

export default ZoneCreationSection;

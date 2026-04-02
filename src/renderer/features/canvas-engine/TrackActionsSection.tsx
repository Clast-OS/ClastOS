import React from 'react';
import type { CurveOnTrack, Track } from './models';

interface TrackActionsSectionProps {
    track: Track;
    onUpdateTrack: (updates: Partial<Track>) => void;
    onRemoveTrack: () => void;
    onMoveTrackLeft?: () => void;
    onMoveTrackRight?: () => void;
}

const TrackActionsSection: React.FC<TrackActionsSectionProps> = ({ track, onUpdateTrack, onRemoveTrack, onMoveTrackLeft, onMoveTrackRight }) => (
    <>
        <section className="space-y-3">
            <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Header Template</div>
            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => onUpdateTrack({ headerTemplate: 'classic' })} className={`px-3 py-2 rounded-[6px] border text-left ${track.headerTemplate !== 'compact' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Classic</button>
                <button type="button" onClick={() => onUpdateTrack({ headerTemplate: 'compact' })} className={`px-3 py-2 rounded-[6px] border text-left ${track.headerTemplate === 'compact' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Compact</button>
            </div>
        </section>
        <section className="space-y-3">
            <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Reorder</div>
            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={onMoveTrackLeft} disabled={!onMoveTrackLeft} className="px-3 py-2 rounded-[6px] border text-left border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-50">Move Left</button>
                <button type="button" onClick={onMoveTrackRight} disabled={!onMoveTrackRight} className="px-3 py-2 rounded-[6px] border text-left border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-50">Move Right</button>
            </div>
        </section>
        <section className="space-y-2">
            <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Curves on this track</div>
            <div className="space-y-2 font-jetbrains text-sm text-[#E5E7EB]">
                {track.curves.map((curveOnTrack: CurveOnTrack) => (
                    <div key={curveOnTrack.instanceId} className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-[2px] border border-[#2D3748]" style={{ backgroundColor: curveOnTrack.color }} />
                        <span>{curveOnTrack.curveName}</span>
                    </div>
                ))}
            </div>
        </section>
        <button type="button" onClick={onRemoveTrack} className="w-full px-3 py-2 bg-[#161B22] border border-[#2D3748] rounded-[6px] text-left text-[#FCA5A5] font-inter">Delete track</button>
    </>
);

export default TrackActionsSection;

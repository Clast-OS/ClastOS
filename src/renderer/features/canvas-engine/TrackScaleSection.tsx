import React from 'react';
import type { CurveOnTrack, Track } from './models';

interface TrackScaleSectionProps {
    track: Track;
    onSetTrackScaleType?: (scaleType: 'linear' | 'log') => void;
}

const TrackScaleSection: React.FC<TrackScaleSectionProps> = ({ track, onSetTrackScaleType }) => {
    const trackScaleType = track.curves.some((item: CurveOnTrack) => item.scaleType === 'log') ? 'log' : 'linear';
    return (
        <section className="space-y-3">
            <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Scale Type</div>
            <div className="grid grid-cols-2 gap-2">
                <button
                    type="button"
                    onClick={() => onSetTrackScaleType?.('linear')}
                    className={`px-3 py-2 rounded-[6px] border text-left ${trackScaleType === 'linear' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                >
                    Linear
                </button>
                <button
                    type="button"
                    onClick={() => onSetTrackScaleType?.('log')}
                    className={`px-3 py-2 rounded-[6px] border text-left ${trackScaleType === 'log' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                >
                    Log
                </button>
            </div>
        </section>
    );
};

export default TrackScaleSection;

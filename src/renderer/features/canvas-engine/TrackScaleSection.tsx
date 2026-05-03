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
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Scale Type</div>
            <div className="grid grid-cols-2 gap-2">
                <button
                    type="button"
                    onClick={() => onSetTrackScaleType?.('linear')}
                    className={`px-3 py-2 rounded-[6px] border text-left ${trackScaleType === 'linear' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary hover:text-white'}`}
                >
                    Linear
                </button>
                <button
                    type="button"
                    onClick={() => onSetTrackScaleType?.('log')}
                    className={`px-3 py-2 rounded-[6px] border text-left ${trackScaleType === 'log' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary hover:text-white'}`}
                >
                    Log
                </button>
            </div>
        </section>
    );
};

export default TrackScaleSection;

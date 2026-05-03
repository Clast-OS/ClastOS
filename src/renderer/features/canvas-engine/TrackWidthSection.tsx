import React from 'react';
import type { Track } from './models';

const PX_PER_CM = 37.8;

interface TrackWidthSectionProps {
    track: Track;
    onUpdateTrack: (updates: Partial<Track>) => void;
}

const TrackWidthSection: React.FC<TrackWidthSectionProps> = ({ track, onUpdateTrack }) => (
    <section className="space-y-3">
        <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Width</div>
        <div className="space-y-2">
            <input
                type="number"
                step="0.1"
                value={Number.isFinite(track.width) ? (track.width / PX_PER_CM) : ''}
                onChange={(event) => {
                    const nextValue = Number.parseFloat(event.target.value);
                    if (Number.isFinite(nextValue)) {
                        onUpdateTrack({ width: Math.max(0.1, nextValue) * PX_PER_CM });
                    }
                }}
                className="w-full bg-surface border border-borderColor rounded-[6px] px-3 py-2 text-sm text-white font-jetbrains"
            />
        </div>
    </section>
);

export default TrackWidthSection;

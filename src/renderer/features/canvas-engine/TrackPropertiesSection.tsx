import React from 'react';
import type { Track } from './models';
import TrackWidthSection from './TrackWidthSection';
import TrackScaleSection from './TrackScaleSection';
import TrackGridSection from './TrackGridSection';
import TrackActionsSection from './TrackActionsSection';
import ZoneCreationSection from './ZoneCreationSection';

interface TrackPropertiesSectionProps {
    track: Track;
    onUpdateTrack: (updates: Partial<Track>) => void;
    onRemoveTrack: () => void;
    onMoveTrackLeft?: () => void;
    onMoveTrackRight?: () => void;
    onSetTrackScaleType?: (scaleType: 'linear' | 'log') => void;
}

const TrackPropertiesSection: React.FC<TrackPropertiesSectionProps> = ({
    track, onUpdateTrack, onRemoveTrack, onMoveTrackLeft, onMoveTrackRight, onSetTrackScaleType,
}) => (
    <div className="p-4 space-y-6">
        <ZoneCreationSection track={track} />
        <TrackWidthSection track={track} onUpdateTrack={onUpdateTrack} />
        <TrackScaleSection track={track} onSetTrackScaleType={onSetTrackScaleType} />
        <TrackGridSection track={track} onUpdateTrack={onUpdateTrack} />
        <TrackActionsSection track={track} onUpdateTrack={onUpdateTrack} onRemoveTrack={onRemoveTrack} onMoveTrackLeft={onMoveTrackLeft} onMoveTrackRight={onMoveTrackRight} />
    </div>
);

export default TrackPropertiesSection;

import type { AutoLayoutTrack } from './projectSettingsTypes';
import { ColorSwatch, formatScaleRange } from './devSettingsTypes';

interface AutoLayoutTrackRowProps {
    track: AutoLayoutTrack;
}

export function AutoLayoutTrackRow({ track }: AutoLayoutTrackRowProps) {
    return (
        <div className="flex flex-wrap items-center gap-2 text-text-muted">
            <span>{track.curve_name}</span>
            <ColorSwatch color={track.color_hex} />
            <span>{track.color_hex}</span>
            <span>{track.scale_type}</span>
            <span>{formatScaleRange(track.scale_min, track.scale_max)}</span>
            {track.scale_reversed && <span>reversed</span>}
        </div>
    );
}

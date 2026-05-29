import { HEADER_HEIGHT } from '../../features/canvas-engine/DepthTrack';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { ZoneTrackView } from './types';

interface Props {
    dragTrackId: string | null;
    handleTrackDown: (view: ZoneTrackView, event: ReactMouseEvent<HTMLDivElement>) => void;
    handleTrackLeave: () => void;
    handleTrackMove: (view: ZoneTrackView, event: ReactMouseEvent<HTMLDivElement>) => void;
    hoverTrackId: string | null;
    zoneTrackViews: ZoneTrackView[];
}

export function ZoneCaptureLayer({ dragTrackId, handleTrackDown, handleTrackLeave, handleTrackMove, hoverTrackId, zoneTrackViews }: Props) {
    return <>{zoneTrackViews.map((view) => <div
        key={`capture-${view.track.trackId}`}
        className="absolute z-20 pointer-events-auto"
        style={{ left: view.x, top: HEADER_HEIGHT, width: view.width, height: view.height, cursor: hoverTrackId === view.track.trackId || dragTrackId === view.track.trackId ? 'ns-resize' : 'default' }}
        onMouseMove={(event) => handleTrackMove(view, event)}
        onMouseLeave={handleTrackLeave}
        onMouseDown={(event) => handleTrackDown(view, event)}
    />)}</>;
}

import type { ZoneState, ZoneTrackView } from './types';
import { ZoneCaptureLayer } from './ZoneCaptureLayer';
import { ZoneCreationLayer } from './ZoneCreationLayer';
import { ZoneTrackOverlay } from './ZoneTrackOverlay';
import { zoneViewMath } from './viewUtils';

interface Props {
    activeTrackId: string | null;
    handleCanvasClick: React.MouseEventHandler<HTMLDivElement>;
    handleCanvasContextMenu: React.MouseEventHandler<HTMLDivElement>;
    handleCanvasMove: React.MouseEventHandler<HTMLDivElement>;
    handleTrackDown: (view: ZoneTrackView, event: React.MouseEvent<HTMLDivElement>) => void;
    handleTrackLeave: () => void;
    handleTrackMove: (view: ZoneTrackView, event: React.MouseEvent<HTMLDivElement>) => void;
    setState: React.Dispatch<React.SetStateAction<ZoneState>>;
    state: ZoneState;
    surfaceHeight: number;
    zoneTrackViews: ZoneTrackView[];
}

export function ZonesOverlay({ activeTrackId, handleCanvasClick, handleCanvasContextMenu, handleCanvasMove, handleTrackDown, handleTrackLeave, handleTrackMove, setState, state, surfaceHeight, zoneTrackViews }: Props) {
    const creationView = zoneViewMath.getTrackView(activeTrackId, zoneTrackViews);
    const cursorLineMd = state.snapMd ?? state.cursorMd;
    const zoneCreationMode = activeTrackId !== null;
    const values = {
        activeBoundaryMd: creationView && state.snapMd !== null ? state.snapMd : null,
        cursorDepthLabel: cursorLineMd === null ? null : zoneViewMath.formatDepth(cursorLineMd),
        cursorLineY: creationView && cursorLineMd !== null ? zoneViewMath.toBodyY(creationView, cursorLineMd) : null,
        dragBoundaryY: creationView && state.dragBoundary ? zoneViewMath.toBodyY(creationView, state.dragBoundary.currentMd) : null,
        pendingY: creationView && state.pendingMd !== null ? zoneViewMath.toBodyY(creationView, state.pendingMd) : null,
    };
    return <div className="absolute inset-0 pointer-events-none">
        {zoneTrackViews.map((view) => <ZoneTrackOverlay key={`zones-${view.track.trackId}`} view={view} activeBoundaryMd={creationView?.track.trackId === view.track.trackId ? values.activeBoundaryMd : null} isActiveTrack={creationView?.track.trackId === view.track.trackId} pendingMd={state.pendingMd} />)}
        {zoneCreationMode
            ? <ZoneCreationLayer cursorDepthLabel={values.cursorDepthLabel} cursorLineY={values.cursorLineY} dragBoundaryY={values.dragBoundaryY} handleCanvasClick={handleCanvasClick} handleCanvasContextMenu={handleCanvasContextMenu} handleCanvasMove={handleCanvasMove} pendingY={values.pendingY} setState={setState} surfaceHeight={surfaceHeight} />
            : <ZoneCaptureLayer dragTrackId={state.dragBoundary?.trackId ?? null} handleTrackDown={handleTrackDown} handleTrackLeave={handleTrackLeave} handleTrackMove={handleTrackMove} hoverTrackId={state.hoverBoundary?.trackId ?? null} zoneTrackViews={zoneTrackViews} />}
    </div>;
}

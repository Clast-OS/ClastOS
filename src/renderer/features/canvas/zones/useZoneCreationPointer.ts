import { useCallback } from 'react';
import type { Dispatch, MouseEvent as ReactMouseEvent, SetStateAction } from 'react';
import { consumeZoneMouse } from '../../../views/zoneCreationMouse';
import type { ZoneState, ZoneTrackView } from './types';
import { zoneBoundaries } from './boundaryUtils';
import { zoneViewMath } from './viewUtils';

interface Params {
    activeTrackId: string | null;
    focusSurface: () => void;
    openPropertiesPanel: () => void;
    selectTrack: (trackId: string | null) => void;
    setError: (message: string | null) => void;
    setState: Dispatch<SetStateAction<ZoneState>>;
    setZoneCreationExitPromptTrackId: (trackId: string | null) => void;
    state: ZoneState;
    createZone: (view: ZoneTrackView, firstMd: number, secondMd: number) => Promise<unknown>;
    zoneTrackViews: ZoneTrackView[];
}

export function useZoneCreationPointer(params: Params) {
    const handleCanvasMove = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
        const view = zoneViewMath.getTrackView(params.activeTrackId, params.zoneTrackViews);
        if (!view) return;
        const localY = event.clientY - event.currentTarget.getBoundingClientRect().top;
        const cursorMd = zoneViewMath.clampDepth(view, zoneViewMath.toDepth(view, localY));
        params.setState((current) => ({ ...current, cursorMd, hoverBoundary: null, snapMd: zoneBoundaries.findSnapMd(view, localY) }));
    }, [params]);
    const handleCanvasClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
        params.focusSurface();
        if (!consumeZoneMouse(event)) return;
        const view = zoneViewMath.getTrackView(params.activeTrackId, params.zoneTrackViews);
        if (!view) return;
        params.setZoneCreationExitPromptTrackId(null);
        const localY = event.clientY - event.currentTarget.getBoundingClientRect().top;
        const rawMd = zoneViewMath.clampDepth(view, zoneViewMath.toDepth(view, localY));
        const nextMd = params.state.snapMd ?? rawMd;
        if (params.state.pendingMd === null) return params.setState((current) => ({ ...current, pendingMd: nextMd }));
        void params.createZone(view, params.state.pendingMd, nextMd).then(() => {
            params.setState((current) => ({ ...current, pendingMd: null, snapMd: null }));
        }).catch((error) => params.setError(error instanceof Error ? error.message : 'Failed to create the zone.'));
    }, [params]);
    const handleCanvasContextMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
        event.preventDefault();
        params.focusSurface();
        if (!params.activeTrackId) return;
        params.selectTrack(params.activeTrackId);
        params.openPropertiesPanel();
    }, [params]);
    return { handleCanvasMove, handleCanvasClick, handleCanvasContextMenu };
}

import { useCallback } from 'react';
import type { Dispatch, MouseEvent as ReactMouseEvent, SetStateAction } from 'react';
import { consumeZoneMouse } from '../../../views/zoneCreationMouse';
import type { ZoneState, ZoneTrackView } from './types';
import { zoneBoundaries } from './boundaryUtils';
import { zoneSlots } from './slotUtils';
import { zoneViewMath } from './viewUtils';

interface Params {
    activeTrackId: string | null;
    dragBoundary: ZoneState['dragBoundary'];
    focusSurface: () => void;
    setState: Dispatch<SetStateAction<ZoneState>>;
    setZoneCreationExitPromptTrackId: (trackId: string | null) => void;
}

export function useZoneTrackCaptureHandlers({ activeTrackId, dragBoundary, focusSurface, setState, setZoneCreationExitPromptTrackId }: Params) {
    const handleTrackMove = useCallback((view: ZoneTrackView, event: ReactMouseEvent<HTMLDivElement>) => {
        const localY = event.clientY - event.currentTarget.getBoundingClientRect().top;
        if (dragBoundary?.trackId === view.track.trackId) {
            const topSlot = view.slots.find((slot) => slot.id === dragBoundary.topSlotId);
            const bottomSlot = view.slots.find((slot) => slot.id === dragBoundary.bottomSlotId);
            if (!topSlot || !bottomSlot) return;
            const nextMd = Math.min(Math.max(zoneViewMath.toDepth(view, localY), topSlot.top_md + zoneSlots.EPS), bottomSlot.base_md - zoneSlots.EPS);
            return setState((current) => current.dragBoundary ? { ...current, dragBoundary: { ...current.dragBoundary, currentMd: nextMd } } : current);
        }
        const boundary = zoneBoundaries.findBoundaryHit(view, localY);
        setState((current) => ({ ...current, hoverBoundary: boundary ? zoneBoundaries.toDragBoundary(view, boundary) : null, snapMd: activeTrackId === view.track.trackId ? zoneBoundaries.findSnapMd(view, localY) : current.snapMd }));
    }, [activeTrackId, dragBoundary, setState]);
    const handleTrackLeave = useCallback(() => {
        if (!dragBoundary) setState((current) => ({ ...current, hoverBoundary: null }));
    }, [dragBoundary, setState]);
    const handleTrackDown = useCallback((view: ZoneTrackView, event: ReactMouseEvent<HTMLDivElement>) => {
        focusSurface();
        const boundary = zoneBoundaries.findBoundaryHit(view, event.clientY - event.currentTarget.getBoundingClientRect().top);
        if (!boundary || !consumeZoneMouse(event)) return;
        setZoneCreationExitPromptTrackId(null);
        setState((current) => ({ ...current, dragBoundary: zoneBoundaries.toDragBoundary(view, boundary) }));
    }, [focusSurface, setState, setZoneCreationExitPromptTrackId]);
    return { handleTrackMove, handleTrackLeave, handleTrackDown };
}

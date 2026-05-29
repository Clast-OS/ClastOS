import { useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { buildResizeBoundaryOp } from '../../features/wellCanvas/trackTypes/zonesTrackGestures';
import type { ZoneDataset } from '../../features/wellCanvas/types/zoneTypes';
import type { ZoneState, ZoneTrackView } from './types';
import { zoneSlots } from './slotUtils';
import { zoneViewMath } from './viewUtils';

interface Params {
    state: ZoneState;
    zoneTrackViews: ZoneTrackView[];
    applyOps: (dataset: ZoneDataset, ops: ReturnType<typeof zoneSlots.buildRenameOps> | ReturnType<typeof buildOps>) => Promise<ZoneDataset>;
    refreshProjectBrowser: () => Promise<void>;
    setError: (message: string | null) => void;
    setState: Dispatch<SetStateAction<ZoneState>>;
}

const buildOps = (topSlotId: string, bottomSlotId: string, newMd: number) => [buildResizeBoundaryOp(topSlotId, bottomSlotId, newMd)];

export function useZoneDragCommit({ state, zoneTrackViews, applyOps, refreshProjectBrowser, setError, setState }: Params) {
    const dragCommitInFlightRef = useRef(false);
    useEffect(() => {
        if (!state.dragBoundary) return undefined;
        const handleMouseUp = () => {
            const drag = state.dragBoundary;
            if (!drag || dragCommitInFlightRef.current) return;
            const view = zoneViewMath.getTrackView(drag.trackId, zoneTrackViews);
            if (!view?.dataset) return;
            dragCommitInFlightRef.current = true;
            void applyOps(view.dataset, buildOps(drag.topSlotId, drag.bottomSlotId, drag.currentMd)).then((dataset) => (
                applyOps(dataset, zoneSlots.buildRenameOps(dataset, new Set(), false))
            )).then(refreshProjectBrowser).then(() => {
                setState((current) => ({ ...current, dragBoundary: null, hoverBoundary: null }));
            }).catch((error) => {
                setState((current) => ({ ...current, dragBoundary: null }));
                setError(error instanceof Error ? error.message : 'Failed to move the zone boundary.');
            }).finally(() => { dragCommitInFlightRef.current = false; });
        };
        window.addEventListener('mouseup', handleMouseUp);
        return () => window.removeEventListener('mouseup', handleMouseUp);
    }, [applyOps, refreshProjectBrowser, setError, setState, state.dragBoundary, zoneTrackViews]);
}

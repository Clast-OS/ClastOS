import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { computePanelViewport } from '../../features/canvas-engine/computePanelViewport';
import type { ZoneDataset } from '../../features/wellCanvas/types/zoneTypes';
import { useCanvasStore } from '../../stores/canvasStore';
import { usePropertiesStore } from '../../stores/propertiesStore';
import { EMPTY_ZONE_STATE, type ZoneState, type ZoneTrackView } from './types';
import { zoneSlots } from './slotUtils';
import { zoneViewMath } from './viewUtils';

interface Params {
    activeCanvasId: string | null;
    surfaceHeight: number;
    focusSurface: () => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    setError: (message: string | null) => void;
    setState: Dispatch<SetStateAction<ZoneState>>;
    applyOps: (dataset: ZoneDataset, ops: ReturnType<typeof zoneSlots.buildRenameOps>) => Promise<ZoneDataset>;
    zoneTrackViews: ZoneTrackView[];
}

export function useZoneCreationMode({ activeCanvasId, surfaceHeight, focusSurface, removeTrack, setError, setState, applyOps, zoneTrackViews }: Params) {
    const setZoneCreationExitPromptTrackId = useCanvasStore((state) => state.setZoneCreationExitPromptTrackId);
    const setZoneCreationTrackId = useCanvasStore((state) => state.setZoneCreationTrackId);
    const selectTrack = useCanvasStore((state) => state.selectTrack);
    const openPropertiesPanel = useCanvasStore((state) => state.openPropertiesPanel);
    const beginZoneCreation = useCallback((trackId: string) => {
        focusSurface();
        const latestCanvasId = activeCanvasId ?? useCanvasStore.getState().activeCanvasId;
        const latestCanvas = useCanvasStore.getState().canvases.find((canvas) => canvas.canvasId === latestCanvasId) ?? null;
        const panel = latestCanvas?.panels.find((item) => item.tracks.some((track) => track.trackId === trackId)) ?? null;
        const viewport = panel ? computePanelViewport(panel, surfaceHeight) : null;
        setZoneCreationTrackId(trackId);
        selectTrack(trackId);
        openPropertiesPanel();
        if (latestCanvasId) usePropertiesStore.getState().setContext({ type: 'track', canvasId: latestCanvasId, trackId });
        setZoneCreationExitPromptTrackId(null);
        setState({ ...EMPTY_ZONE_STATE, cursorMd: viewport ? (viewport.depthFrom + viewport.depthTo) / 2 : null });
    }, [activeCanvasId, focusSurface, openPropertiesPanel, selectTrack, setState, setZoneCreationExitPromptTrackId, setZoneCreationTrackId, surfaceHeight]);
    const finalizeCreation = useCallback(async (fillGaps: boolean) => {
        const view = zoneViewMath.getTrackView(useCanvasStore.getState().zoneCreationTrackId, zoneTrackViews);
        if (!view) return setState(() => { setZoneCreationTrackId(null); setZoneCreationExitPromptTrackId(null); return { ...EMPTY_ZONE_STATE }; });
        try {
            if (!view.track.zoneDatasetId || !view.dataset) {
                if (activeCanvasId) removeTrack(activeCanvasId, view.panelId, view.track.trackId);
            } else {
                await applyOps(view.dataset, zoneSlots.buildRenameOps(view.dataset, new Set(), fillGaps));
            }
            setZoneCreationTrackId(null);
            setZoneCreationExitPromptTrackId(null);
            setState({ ...EMPTY_ZONE_STATE });
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Failed to exit zone creation mode.');
        }
    }, [activeCanvasId, applyOps, removeTrack, setError, setState, setZoneCreationExitPromptTrackId, setZoneCreationTrackId, zoneTrackViews]);
    return { beginZoneCreation, finalizeCreation };
}

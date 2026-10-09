import { useEffect, useMemo, useState } from 'react';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { useZonesTrackStore } from '../../wellCanvas/zonesTrackStore';
import { useCanvasStore } from '../canvasStore';
import { buildZoneTrackViews } from './buildZoneTrackViews';
import { EMPTY_ZONE_STATE, type CanvasZonesParams } from './types';
import { useZoneCreationMode } from './useZoneCreationMode';
import { useZoneCreationPointer } from './useZoneCreationPointer';
import { useZoneDatasetEdits } from './useZoneDatasetEdits';
import { useZoneDragCommit } from './useZoneDragCommit';
import { useZoneTrackCaptureHandlers } from './useZoneTrackCaptureHandlers';
import { useZoneTrackDatasetSync } from './useZoneTrackDatasetSync';
import { ZonesOverlay } from './ZonesOverlay';
import { ProposalZonesOverlay } from './ProposalZonesOverlay';
import { ProposalDecisionCard } from '../../agent/proposals/ProposalDecisionCard';
import { useProposalStore } from '../../agent/proposals/useProposalStore';

export function useCanvasZones(params: CanvasZonesParams) {
    const refreshProjectBrowser = useProjectStore((state) => state.refreshProjectBrowser);
    const projectId = useProjectStore((state) => state.currentProject?.project_id ?? null);
    const datasetsByWell = useZonesTrackStore((state) => state.datasetsByWell);
    const loadedDatasets = useZonesTrackStore((state) => state.loadedDatasets);
    const loadDatasetsForWell = useZonesTrackStore((state) => state.loadDatasetsForWell);
    const loadDataset = useZonesTrackStore((state) => state.loadDataset);
    const setLoadedDataset = useZonesTrackStore((state) => state.setLoadedDataset);
    const activeTrackId = useCanvasStore((state) => state.zoneCreationTrackId);
    const setZoneCreationExitPromptTrackId = useCanvasStore((state) => state.setZoneCreationExitPromptTrackId);
    const openPropertiesPanel = useCanvasStore((state) => state.openPropertiesPanel);
    const selectTrack = useCanvasStore((state) => state.selectTrack);
    const [state, setState] = useState(EMPTY_ZONE_STATE);
    const zoneTrackViews = useMemo(() => buildZoneTrackViews(params.activeCanvas, params.surfaceHeight, params.trackLayoutItems, loadedDatasets), [loadedDatasets, params.activeCanvas, params.surfaceHeight, params.trackLayoutItems]);
    const startPolling = useProposalStore((state) => state.startPolling);
    const stopPolling = useProposalStore((state) => state.stopPolling);
    useEffect(() => {
        startPolling(projectId);
        return () => stopPolling();
    }, [projectId, startPolling, stopPolling]);
    useZoneTrackDatasetSync({ activeCanvasId: params.activeCanvasId, zoneTrackViews, loadDataset, setError: params.setError, updateTrackProperties: params.updateTrackProperties });
    const edits = useZoneDatasetEdits({ activeCanvasId: params.activeCanvasId, primaryWellId: params.primaryWellId, primaryWellName: params.primaryWellName, refreshProjectBrowser, loadDatasetsForWell, setLoadedDataset, updateTrackProperties: params.updateTrackProperties, datasetsByWell });
    const creationMode = useZoneCreationMode({ activeCanvasId: params.activeCanvasId, surfaceHeight: params.surfaceHeight, focusSurface: params.focusSurface, removeTrack: params.removeTrack, setError: params.setError, setState, applyOps: edits.applyOps, zoneTrackViews });
    const trackHandlers = useZoneTrackCaptureHandlers({ activeTrackId, dragBoundary: state.dragBoundary, focusSurface: params.focusSurface, setState, setZoneCreationExitPromptTrackId });
    const creationPointer = useZoneCreationPointer({ activeTrackId, focusSurface: params.focusSurface, openPropertiesPanel, selectTrack, setError: params.setError, setState, setZoneCreationExitPromptTrackId, state, createZone: edits.createZone, zoneTrackViews });
    useZoneDragCommit({ state, zoneTrackViews, applyOps: edits.applyOps, refreshProjectBrowser, setError: params.setError, setState });
    return {
        beginZoneCreation: creationMode.beginZoneCreation,
        finalizeCreation: creationMode.finalizeCreation,
        zoneCreationMode: activeTrackId !== null,
        zonesOverlay: params.activeCanvas ? <>
            <ZonesOverlay activeTrackId={activeTrackId} handleCanvasClick={creationPointer.handleCanvasClick} handleCanvasContextMenu={creationPointer.handleCanvasContextMenu} handleCanvasMove={creationPointer.handleCanvasMove} handleTrackDown={trackHandlers.handleTrackDown} handleTrackLeave={trackHandlers.handleTrackLeave} handleTrackMove={trackHandlers.handleTrackMove} setState={setState} state={state} surfaceHeight={params.surfaceHeight} zoneTrackViews={zoneTrackViews} />
            <ProposalZonesOverlay views={zoneTrackViews} />
            <ProposalDecisionCard />
        </> : null,
    };
}

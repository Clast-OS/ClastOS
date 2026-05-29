import { useEffect, useRef } from 'react';
import type { Track } from '../../features/canvas-engine/models';
import { BackendRequestError } from '../../lib/backendErrors';
import type { ZoneTrackView } from './types';

interface Params {
    activeCanvasId: string | null;
    zoneTrackViews: ZoneTrackView[];
    loadDataset: (datasetId: string) => Promise<unknown>;
    setError: (message: string | null) => void;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<Track>) => void;
}

export function useZoneTrackDatasetSync({ activeCanvasId, zoneTrackViews, loadDataset, setError, updateTrackProperties }: Params) {
    const missingDatasetIdsRef = useRef(new Set<string>());
    useEffect(() => {
        zoneTrackViews.forEach((view) => {
            const datasetId = view.track.zoneDatasetId;
            if (!datasetId || view.dataset || missingDatasetIdsRef.current.has(datasetId)) return;
            void loadDataset(datasetId).catch((error) => {
                if (!(error instanceof BackendRequestError) || error.status !== 404) return setError(error instanceof Error ? error.message : 'Failed to load zonation dataset.');
                missingDatasetIdsRef.current.add(datasetId);
                if (!activeCanvasId) return;
                updateTrackProperties(activeCanvasId, view.panelId, view.track.trackId, {
                    zoneDatasetId: null, zoneDatasetName: null, zoneWellId: null, zoneWellName: null, zoneEnvelopeTopMd: null, zoneEnvelopeBaseMd: null,
                });
            });
        });
    }, [activeCanvasId, loadDataset, setError, updateTrackProperties, zoneTrackViews]);
    useEffect(() => {
        if (!activeCanvasId) return;
        zoneTrackViews.forEach((view) => {
            if (!view.dataset) return;
            if (view.track.label === view.dataset.name && view.track.zoneDatasetName === view.dataset.name && view.track.zoneEnvelopeTopMd === view.dataset.envelope_top_md && view.track.zoneEnvelopeBaseMd === view.dataset.envelope_base_md) return;
            updateTrackProperties(activeCanvasId, view.panelId, view.track.trackId, {
                label: view.dataset.name, zoneDatasetName: view.dataset.name, zoneEnvelopeTopMd: view.dataset.envelope_top_md, zoneEnvelopeBaseMd: view.dataset.envelope_base_md,
            });
        });
    }, [activeCanvasId, updateTrackProperties, zoneTrackViews]);
}

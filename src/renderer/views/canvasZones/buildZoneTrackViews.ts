import { computePanelViewport } from '../../features/canvas-engine/computePanelViewport';
import { HEADER_HEIGHT } from '../../features/canvas-engine/DepthTrack';
import type { CanvasDocument } from '../../features/canvas-engine/models';
import type { ZoneDataset } from '../../features/wellCanvas/types/zoneTypes';
import type { TrackLayoutItem } from '../useCanvasViewLayoutSelectors';
import type { ZoneTrackView } from './types';

export function buildZoneTrackViews(
    activeCanvas: CanvasDocument | null,
    surfaceHeight: number,
    trackLayoutItems: TrackLayoutItem[],
    loadedDatasets: Record<string, ZoneDataset>,
) {
    if (!activeCanvas || surfaceHeight <= HEADER_HEIGHT) return [];
    return activeCanvas.panels.flatMap((panel) => {
        const viewport = computePanelViewport(panel, surfaceHeight);
        return panel.tracks.filter((track) => track.trackType === 'zones').map((track) => {
            const layout = trackLayoutItems.find((item) => item.trackId === track.trackId);
            if (!layout) return null;
            const datasetId = track.zoneDatasetId ?? null;
            const dataset = datasetId ? loadedDatasets[datasetId] ?? null : null;
            return {
                panelId: panel.panelId,
                panelName: panel.name,
                track,
                x: layout.x,
                width: layout.width,
                height: surfaceHeight - HEADER_HEIGHT,
                depthFrom: viewport.depthFrom,
                depthTo: viewport.depthTo,
                pixelsPerUnit: viewport.pixelsPerUnit,
                dataset,
                slots: dataset?.slots ?? [],
            } satisfies ZoneTrackView;
        }).filter((item): item is ZoneTrackView => item !== null);
    });
}

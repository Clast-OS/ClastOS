import type { CanvasDocument, Track } from '../../features/canvas-engine/models';
import type { ZoneDataset, ZoneSlot } from '../../features/wellCanvas/types/zoneTypes';
import type { TrackLayoutItem } from '../useCanvasViewLayoutSelectors';

export interface ZoneTrackView {
    panelId: string;
    panelName: string;
    track: Track;
    x: number;
    width: number;
    height: number;
    depthFrom: number;
    depthTo: number;
    pixelsPerUnit: number;
    dataset: ZoneDataset | null;
    slots: ZoneSlot[];
}

export interface BoundaryHit { md: number; topSlotId: string; bottomSlotId: string; }

export interface DragBoundary extends BoundaryHit {
    trackId: string;
    panelId: string;
    currentMd: number;
}

export interface ZoneState {
    pendingMd: number | null;
    cursorMd: number | null;
    hoverBoundary: DragBoundary | null;
    dragBoundary: DragBoundary | null;
    snapMd: number | null;
}

export interface CanvasZonesParams {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    primaryWellId: string | null;
    primaryWellName: string | null;
    focusSurface: () => void;
    surfaceHeight: number;
    trackLayoutItems: TrackLayoutItem[];
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Partial<Track>) => void;
    removeTrack: (canvasId: string, panelId: string, trackId: string) => void;
    setError: (message: string | null) => void;
}

export const EMPTY_ZONE_STATE: ZoneState = {
    pendingMd: null,
    cursorMd: null,
    hoverBoundary: null,
    dragBoundary: null,
    snapMd: null,
};

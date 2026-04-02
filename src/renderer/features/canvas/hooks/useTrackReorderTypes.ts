import type { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import type { CurveOnTrack } from '../../canvas-engine/models';

export interface TrackLayoutItem {
    panelId: string;
    trackId: string;
    x: number;
    width: number;
}

export interface CanvasLike {
    canvasId: string;
    panels: Array<{
        panelId: string;
        tracks: Array<{ trackId: string; curves: CurveOnTrack[] }>;
    }>;
}

export interface UseTrackReorderParams {
    engineRef: React.RefObject<CanvasEngine | null>;
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    activeCanvas: CanvasLike | null;
    activeCanvasId: string | null;
    trackLayoutItems: TrackLayoutItem[];
    reorderTrack: (canvasId: string, panelId: string, fromIndex: number, toIndex: number) => void;
}

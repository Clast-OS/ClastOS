import type { CurveOnTrack } from '../../canvas-engine/models';

export interface TrackLayoutItem {
    panelId: string;
    trackId: string;
    x: number;
    width: number;
}

export interface UseBaselineDragParams {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    activeCanvasId: string | null;
    trackLayoutItems: TrackLayoutItem[];
    pixelToCurveValue: (x: number, curve: CurveOnTrack, trackWidth: number) => number;
    resolveReferenceFillDefaults: (curve: CurveOnTrack) => {
        color: string;
        positiveColor: string;
        negativeColor: string;
        opacity: number;
    };
    resolveFillOrder: (curve: CurveOnTrack) => number;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: Record<string, unknown>) => void;
}

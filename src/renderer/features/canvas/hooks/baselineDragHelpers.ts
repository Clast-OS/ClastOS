import type { CurveOnTrack } from '../../canvas-engine/models';

export interface TrackLayoutItem {
    panelId: string;
    trackId: string;
    x: number;
    width: number;
}

export interface BaselineDragUpdateDeps {
    activeCanvasId: string | null;
    trackLayoutItems: TrackLayoutItem[];
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    pixelToCurveValue: (x: number, curve: CurveOnTrack, trackWidth: number) => number;
    resolveReferenceFillDefaults: (curve: CurveOnTrack) => {
        color: string; positiveColor: string; negativeColor: string; opacity: number;
    };
    resolveFillOrder: (curve: CurveOnTrack) => number;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string,
        instanceId: string, updates: Record<string, unknown>) => void;
}

export function getLocalX(
    event: MouseEvent,
    surfaceRect: DOMRect,
    scrollLeft: number,
): number {
    return event.clientX - surfaceRect.left + scrollLeft;
}

export function computeFillValue(
    localX: number,
    targetTrack: TrackLayoutItem,
    curve: CurveOnTrack,
    pixelToCurveValue: (x: number, curve: CurveOnTrack, trackWidth: number) => number,
): number {
    const clampedX = Math.max(
        targetTrack.x,
        Math.min(localX, targetTrack.x + targetTrack.width),
    );
    return pixelToCurveValue(clampedX - targetTrack.x, curve, targetTrack.width);
}

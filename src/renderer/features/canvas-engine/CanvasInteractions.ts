import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import type { CanvasDocument } from './models';
import { computePrimaryViewport } from './ViewportCalculator';
import type { CurveTrack } from './CurveTrack';

export interface InteractionHandlers {
    onViewportChange?: (panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
    onCursorDepthChange?: (depth: number | null) => void;
    onCursorPositionChange?: (position: { x: number; y: number } | null) => void;
    onCurveSelect?: (instanceId: string | null, subItem?: 'curve' | 'shading' | null, additive?: boolean) => void;
    onTrackSelect?: (trackId: string | null) => void;
}

export function handleWheel(
    event: WheelEvent,
    canvasDocument: CanvasDocument | null,
    screenHeight: number,
    handlers: InteractionHandlers,
): void {
    const primaryViewport = computePrimaryViewport(canvasDocument, screenHeight);
    if (!primaryViewport) return;
    event.preventDefault();
    const { panelId, viewport } = primaryViewport;
    const rect = (event.target as HTMLCanvasElement).getBoundingClientRect();
    const cursorY = event.clientY - rect.top;
    const visibleHeight = screenHeight - HEADER_HEIGHT;
    const currentSpan = viewport.depthTo - viewport.depthFrom;
    let nextDepthFrom = viewport.depthFrom;
    let nextDepthTo = viewport.depthTo;
    if (event.metaKey || event.ctrlKey) {
        const zoomFactor = event.deltaY > 0 ? 1.1 : 0.9;
        const anchorRatio = Math.max(0, Math.min(1, (cursorY - HEADER_HEIGHT) / Math.max(visibleHeight, 1)));
        const anchorDepth = viewport.depthFrom + currentSpan * anchorRatio;
        const nextSpan = Math.max(currentSpan * zoomFactor, 1);
        nextDepthFrom = anchorDepth - nextSpan * anchorRatio;
        nextDepthTo = nextDepthFrom + nextSpan;
    } else {
        const deltaDepth = event.deltaY / viewport.pixelsPerUnit;
        nextDepthFrom += deltaDepth;
        nextDepthTo += deltaDepth;
    }
    handlers.onViewportChange?.(panelId, { depthFrom: nextDepthFrom, depthTo: nextDepthTo });
}

export function handleMouseMove(
    event: MouseEvent,
    crosshair: PIXI.Graphics,
    crosshairEnabled: boolean,
    canvasDocument: CanvasDocument | null,
    screenHeight: number,
    handlers: InteractionHandlers,
): { cursorDepth: number | null; dirty: boolean } {
    if (!crosshairEnabled) return { cursorDepth: null, dirty: false };
    const primaryViewport = computePrimaryViewport(canvasDocument, screenHeight);
    if (!primaryViewport) return { cursorDepth: null, dirty: false };
    const rect = (event.target as HTMLCanvasElement).getBoundingClientRect();
    const mouseY = event.clientY - rect.top;
    if (mouseY < HEADER_HEIGHT) {
        crosshair.clear();
        handlers.onCursorDepthChange?.(null);
        handlers.onCursorPositionChange?.(null);
        return { cursorDepth: null, dirty: true };
    }
    const depth = primaryViewport.viewport.depthFrom + (mouseY - HEADER_HEIGHT) / primaryViewport.viewport.pixelsPerUnit;
    crosshair.clear();
    crosshair.lineStyle(1, 0x3B82F6, 0.5);
    crosshair.moveTo(0, mouseY).lineTo(screenWidthFromEvent(event), mouseY);
    handlers.onCursorDepthChange?.(depth);
    handlers.onCursorPositionChange?.({ x: event.clientX - rect.left, y: mouseY });
    return { cursorDepth: depth, dirty: true };
}

export function handlePointerDown(
    event: PointerEvent,
    flattenedTracks: Array<{ trackId: string; x: number; width: number }>,
    curveTracks: Map<string, CurveTrack>,
    handlers: InteractionHandlers,
): void {
    const rect = (event.target as HTMLCanvasElement).getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const track = flattenedTracks.find((t) => localX >= t.x && localX <= t.x + t.width) ?? null;
    if (!track) {
        handlers.onTrackSelect?.(null);
        handlers.onCurveSelect?.(null, null, false);
        return;
    }
    const curveTrack = curveTracks.get(track.trackId);
    if (!curveTrack) return;
    const hit = curveTrack.hitTest(localX - track.x, localY);
    if (hit.curveInstanceId) handlers.onCurveSelect?.(hit.curveInstanceId, 'curve', event.metaKey || event.ctrlKey);
    else { handlers.onTrackSelect?.(hit.trackId); handlers.onCurveSelect?.(null); }
}

export function handleMouseLeave(
    crosshair: PIXI.Graphics,
    handlers: InteractionHandlers,
): void {
    crosshair.clear();
    handlers.onCursorDepthChange?.(null);
    handlers.onCursorPositionChange?.(null);
}

function screenWidthFromEvent(event: MouseEvent): number {
    return (event.target as HTMLCanvasElement).parentElement?.clientWidth ?? 0;
}

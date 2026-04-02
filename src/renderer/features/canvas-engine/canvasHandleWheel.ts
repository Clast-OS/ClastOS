import { HEADER_HEIGHT } from './DepthTrack';
import type { CanvasDocument } from './models';
import { computePrimaryViewport } from './ViewportCalculator';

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

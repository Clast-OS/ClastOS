import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import type { CanvasDocument } from './models';
import { computePrimaryViewport } from './ViewportCalculator';
import type { InteractionHandlers } from './canvasHandleWheel';

export function handleMouseMove(
    event: MouseEvent,
    crosshair: PIXI.Graphics,
    crosshairEnabled: boolean,
    canvasDocument: CanvasDocument | null,
    screenHeight: number,
    handlers: InteractionHandlers,
    zoneCreationActive?: boolean,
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
    const crosshairColor = zoneCreationActive ? 0x10B981 : 0x3B82F6;
    crosshair.lineStyle(1, crosshairColor, 0.5);
    crosshair.moveTo(0, mouseY).lineTo(screenWidthFromEvent(event), mouseY);
    handlers.onCursorDepthChange?.(depth);
    handlers.onCursorPositionChange?.({ x: event.clientX - rect.left, y: mouseY });
    return { cursorDepth: depth, dirty: true };
}

function screenWidthFromEvent(event: MouseEvent): number {
    return (event.target as HTMLCanvasElement).parentElement?.clientWidth ?? 0;
}

import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import type { ViewportState } from './types';

export interface CrosshairCallbacks {
    onCursorDepthChange?: (depth: number | null) => void;
    onCursorPositionChange?: (position: { x: number; y: number } | null) => void;
}

export interface CrosshairResult {
    depth: number | null;
}

/** Clears crosshair and fires null callbacks. */
export function clearCrosshair(
    crosshair: PIXI.Graphics,
    callbacks: CrosshairCallbacks,
): void {
    crosshair.clear();
    callbacks.onCursorDepthChange?.(null);
    callbacks.onCursorPositionChange?.(null);
}

/**
 * Handles mousemove: draws the horizontal crosshair line and returns the
 * computed depth, or null when the cursor is in the header area.
 */
export function handleCrosshairMouseMove(
    event: MouseEvent,
    crosshair: PIXI.Graphics,
    canvasRect: DOMRect,
    screenWidth: number,
    viewport: ViewportState,
    callbacks: CrosshairCallbacks,
): CrosshairResult {
    const mouseY = event.clientY - canvasRect.top;

    if (mouseY < HEADER_HEIGHT) {
        clearCrosshair(crosshair, callbacks);
        return { depth: null };
    }

    const depth = viewport.depthFrom + (mouseY - HEADER_HEIGHT) / viewport.pixelsPerUnit;

    crosshair.clear();
    crosshair.lineStyle(1, 0x3B82F6, 0.5);
    crosshair.moveTo(0, mouseY);
    crosshair.lineTo(screenWidth, mouseY);

    callbacks.onCursorDepthChange?.(depth);
    callbacks.onCursorPositionChange?.({
        x: event.clientX - canvasRect.left,
        y: mouseY,
    });

    return { depth };
}

import * as PIXI from 'pixi.js';
import type { InteractionHandlers } from './canvasHandleWheel';

export function handleMouseLeave(crosshair: PIXI.Graphics, handlers: InteractionHandlers): void {
    crosshair.clear();
    handlers.onCursorDepthChange?.(null);
    handlers.onCursorPositionChange?.(null);
}

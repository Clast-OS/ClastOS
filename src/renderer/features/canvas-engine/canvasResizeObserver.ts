import type { CanvasEngineInternals } from './canvasEngineInternals';
import { engineRender } from './CanvasEngineEvents';

const RESIZE_SETTLE_MS = 120;

export function createCanvasResizeObserver(state: CanvasEngineInternals) {
    return new ResizeObserver(() => scheduleCanvasResize(state));
}

export function scheduleCanvasResize(state: CanvasEngineInternals) {
    if (state.resizeFrameId !== null) cancelAnimationFrame(state.resizeFrameId);
    if (state.resizeTimerId !== null) clearTimeout(state.resizeTimerId);
    state.resizeTimerId = setTimeout(() => {
        state.resizeTimerId = null;
        state.resizeFrameId = requestAnimationFrame(() => {
            state.resizeFrameId = null;
            const w = state.container.clientWidth;
            const h = state.container.clientHeight;
            if (w <= 0 || h <= 0 || !state.renderingEnabled) return;
            state.app.renderer.resize(w, h);
            engineRender(state);
            state.isDirty = false;
        });
    }, RESIZE_SETTLE_MS);
}

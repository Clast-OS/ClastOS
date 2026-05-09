import { describe, expect, it, vi } from 'vitest';
import { scheduleCanvasResize } from './canvasResizeObserver';
import { engineRender } from './CanvasEngineEvents';

vi.mock('./CanvasEngineEvents', () => ({ engineRender: vi.fn() }));

describe('scheduleCanvasResize', () => {
    it('coalesces resize work into the latest animation frame', () => {
        let frame = 0;
        const callbacks = new Map<number, FrameRequestCallback>();
        const originalCancel = globalThis.cancelAnimationFrame;
        const originalRequest = globalThis.requestAnimationFrame;
        const cancel = vi.fn();
        globalThis.cancelAnimationFrame = cancel as typeof cancelAnimationFrame;
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            frame += 1;
            callbacks.set(frame, cb);
            return frame;
        }) as typeof requestAnimationFrame;
        const resize = vi.fn();
        const render = vi.fn();
        const state = {
            app: { renderer: { resize }, render },
            container: { clientWidth: 640, clientHeight: 480 },
            renderingEnabled: true,
            resizeTimerId: null,
            resizeFrameId: null,
            isDirty: true,
        } as unknown as Parameters<typeof scheduleCanvasResize>[0];

        scheduleCanvasResize(state);
        scheduleCanvasResize(state);
        expect(resize).not.toHaveBeenCalled();
        expect(cancel).toHaveBeenCalledWith(1);
        const latest = callbacks.get(2);
        latest?.(16);

        expect(resize).toHaveBeenCalledWith(640, 480);
        expect(engineRender).toHaveBeenCalledWith(state);
        expect(render.mock.calls.length).toBe(1);
        expect(state.isDirty).toBe(false);
        globalThis.cancelAnimationFrame = originalCancel;
        globalThis.requestAnimationFrame = originalRequest;
    });
});

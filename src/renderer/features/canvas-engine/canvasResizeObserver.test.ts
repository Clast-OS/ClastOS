import { describe, expect, it, vi } from 'vitest';
import { scheduleCanvasResize } from './canvasResizeObserver';
import { engineRender } from './CanvasEngineEvents';

vi.mock('./CanvasEngineEvents', () => ({ engineRender: vi.fn() }));

describe('scheduleCanvasResize', () => {
    it('coalesces resize work and renders in the animation frame', () => {
        let frame = 0;
        let run: FrameRequestCallback | null = null;
        const originalCancel = globalThis.cancelAnimationFrame;
        const originalRequest = globalThis.requestAnimationFrame;
        const cancel = vi.fn();
        globalThis.cancelAnimationFrame = cancel as typeof cancelAnimationFrame;
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            run = cb;
            frame += 1;
            return frame;
        }) as typeof requestAnimationFrame;
        const resize = vi.fn();
        const state = {
            app: { renderer: { resize } },
            container: { clientWidth: 640, clientHeight: 480 },
            renderingEnabled: true,
            resizeFrameId: null,
            isDirty: true,
        } as unknown as Parameters<typeof scheduleCanvasResize>[0];

        scheduleCanvasResize(state);
        scheduleCanvasResize(state);
        expect(cancel).toHaveBeenCalledWith(1);
        if (run) (run as (time: number) => void)(16);

        expect(resize).toHaveBeenCalledWith(640, 480);
        expect(engineRender).toHaveBeenCalledWith(state);
        expect(state.isDirty).toBe(false);
        globalThis.cancelAnimationFrame = originalCancel;
        globalThis.requestAnimationFrame = originalRequest;
    });
});

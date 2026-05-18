import { describe, expect, it, vi } from 'vitest';
import { handleCanvasShortcuts } from './useCanvasKeyboardShortcuts';

function keyEvent(key: string, ctrlKey = true) {
    return { key, ctrlKey, metaKey: false, preventDefault: vi.fn() };
}

describe('handleCanvasShortcuts', () => {
    it('binds ctrl+n canvases to the visible view', () => {
        const event = keyEvent('n');
        const createCanvas = vi.fn(() => 'canvas-2');
        const setActiveCanvas = vi.fn();
        const bindCanvasToView = vi.fn();

        const handled = handleCanvasShortcuts(event as never, {
            activeCanvas: null,
            activeCanvasId: 'canvas-1',
            canvases: [{ canvasId: 'canvas-1', name: 'Canvas 1' }],
            selectedCurveContext: null,
            nextCanvasName: 'Canvas 2',
            createCanvas,
            setActiveCanvas,
            bindCanvasToView,
            addCurveToTrack: vi.fn(),
        });

        expect(handled).toBe(true);
        expect(createCanvas).toHaveBeenCalledWith('Canvas 2');
        expect(setActiveCanvas).toHaveBeenCalledWith('canvas-2');
        expect(bindCanvasToView).toHaveBeenCalledWith('canvas-2');
    });

    it('binds ctrl+tab canvas switches to the visible view', () => {
        const event = keyEvent('Tab');
        const setActiveCanvas = vi.fn();
        const bindCanvasToView = vi.fn();

        const handled = handleCanvasShortcuts(event as never, {
            activeCanvas: { canvasId: 'canvas-1' },
            activeCanvasId: 'canvas-1',
            canvases: [
                { canvasId: 'canvas-1', name: 'Canvas 1' },
                { canvasId: 'canvas-2', name: 'Canvas 2' },
            ],
            selectedCurveContext: null,
            nextCanvasName: 'Canvas 3',
            createCanvas: vi.fn(),
            setActiveCanvas,
            bindCanvasToView,
            addCurveToTrack: vi.fn(),
        });

        expect(handled).toBe(true);
        expect(setActiveCanvas).toHaveBeenCalledWith('canvas-2');
        expect(bindCanvasToView).toHaveBeenCalledWith('canvas-2');
    });
});

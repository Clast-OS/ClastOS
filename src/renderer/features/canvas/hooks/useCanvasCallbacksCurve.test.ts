import { describe, expect, it, vi } from 'vitest';
import { useCanvasCallbacksCurve } from './useCanvasCallbacksCurve';

describe('useCanvasCallbacksCurve', () => {
    it('binds the visible view to a new empty canvas', () => {
        const createCanvas = vi.fn(() => 'canvas-2');
        const setActiveCanvas = vi.fn();
        const bindCanvasToView = vi.fn();
        const callbacks = useCanvasCallbacksCurve({
            activeCanvas: null,
            primaryWellId: 'well-1',
            primaryWellName: 'Well 1',
            nextCanvasName: 'Canvas 2',
            jumpDepthDraft: '',
            activeDepthRange: null,
            createCanvas,
            createCanvasFromTemplate: vi.fn(),
            setActiveCanvas,
            bindCanvasToView,
            updatePrimaryViewport: vi.fn(),
            setError: vi.fn(),
            setJumpDepthDraft: vi.fn(),
            setIsJumpDepthOpen: vi.fn(),
        });

        callbacks.handleCreateCanvas('empty');

        expect(createCanvas).toHaveBeenCalledWith('Canvas 2');
        expect(setActiveCanvas).toHaveBeenCalledWith('canvas-2');
        expect(bindCanvasToView).toHaveBeenCalledWith('canvas-2');
    });
});

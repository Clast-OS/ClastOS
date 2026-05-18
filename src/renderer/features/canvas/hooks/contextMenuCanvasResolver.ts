import type { CanvasDocument } from '../../canvas-engine/models';
import { useCanvasStore } from '../../../stores/canvasStore';

export function ensureCanvas(
    activeCanvasId: string | null,
    createCanvas: (name: string) => string,
    setActiveCanvas: (canvasId: string) => void,
    bindCanvasToView: (canvasId: string) => void,
    nextCanvasName: string,
): string | null {
    let canvasId = activeCanvasId;
    if (!canvasId) {
        canvasId = createCanvas(nextCanvasName);
        setActiveCanvas(canvasId);
        bindCanvasToView(canvasId);
    }
    return canvasId;
}

export function resolveCanvas(
    canvasId: string,
    setError: (msg: string | null) => void,
): CanvasDocument | null {
    const canvas =
        useCanvasStore
            .getState()
            .canvases.find((item) => item.canvasId === canvasId) ?? null;
    if (!canvas || canvas.panels.length === 0) {
        setError('Well Canvas is missing its primary panel');
        return null;
    }
    return canvas;
}

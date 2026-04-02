import type { ViewportState } from '../../../stores/canvasStore';
import { pixelToDepth } from './pixelToDepth';

export const zoomViewport = (
    viewport: ViewportState,
    zoomFactor: number,
    anchorY: number,
    height: number,
): ViewportState => {
    const anchorDepth = pixelToDepth(anchorY, viewport, 0);
    const nextPixelsPerUnit = Math.max(viewport.pixelsPerUnit * zoomFactor, Number.MIN_VALUE);
    const nextDepthSpan = height / nextPixelsPerUnit;
    const anchorRatio = height === 0 ? 0 : anchorY / height;
    const nextDepthFrom = anchorDepth - nextDepthSpan * anchorRatio;

    return {
        depthFrom: nextDepthFrom,
        depthTo: nextDepthFrom + nextDepthSpan,
        pixelsPerUnit: nextPixelsPerUnit,
    };
};

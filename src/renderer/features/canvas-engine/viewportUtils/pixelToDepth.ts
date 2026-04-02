import type { ViewportState } from '../../../stores/canvasStore';

export const pixelToDepth = (
    y: number,
    viewport: ViewportState,
    headerHeight: number,
): number => {
    return viewport.depthFrom + (y - headerHeight) / viewport.pixelsPerUnit;
};

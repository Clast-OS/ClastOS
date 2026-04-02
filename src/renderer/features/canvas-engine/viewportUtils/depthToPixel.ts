import type { ViewportState } from '../../../stores/canvasStore';

export const depthToPixel = (
    depth: number,
    viewport: ViewportState,
    headerHeight: number,
): number => {
    return headerHeight + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
};

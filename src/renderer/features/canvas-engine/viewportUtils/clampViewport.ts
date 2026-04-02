import type { ViewportState } from '../../../stores/canvasStore';

export const clampViewport = (
    viewport: ViewportState,
    dataDepthFrom: number,
    dataDepthTo: number,
    height: number,
): ViewportState => {
    const visibleDepthSpan = Math.max(height / Math.max(viewport.pixelsPerUnit, Number.MIN_VALUE), 0);
    const dataDepthSpan = dataDepthTo - dataDepthFrom;

    if (dataDepthSpan <= visibleDepthSpan) {
        return {
            depthFrom: dataDepthFrom,
            depthTo: dataDepthTo,
            pixelsPerUnit: viewport.pixelsPerUnit,
        };
    }

    const maxDepthFrom = dataDepthTo - visibleDepthSpan;
    const clampedDepthFrom = Math.min(Math.max(viewport.depthFrom, dataDepthFrom), maxDepthFrom);

    return {
        depthFrom: clampedDepthFrom,
        depthTo: clampedDepthFrom + visibleDepthSpan,
        pixelsPerUnit: viewport.pixelsPerUnit,
    };
};

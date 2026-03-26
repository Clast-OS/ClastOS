import type { ViewportState } from '../../stores/canvasStore';

export interface DepthTick {
    depth: number;
    y: number;
}

export const depthToPixel = (
    depth: number,
    viewport: ViewportState,
    headerHeight: number,
): number => {
    return headerHeight + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
};

export const pixelToDepth = (
    y: number,
    viewport: ViewportState,
    headerHeight: number,
): number => {
    return viewport.depthFrom + (y - headerHeight) / viewport.pixelsPerUnit;
};

export const calculateTickInterval = (pixelsPerUnit: number): number => {
    if (pixelsPerUnit > 10) {
        return 1;
    }
    if (pixelsPerUnit > 1) {
        return 10;
    }
    if (pixelsPerUnit > 0.1) {
        return 100;
    }
    return 1000;
};

export const getVisibleTicks = (
    viewport: ViewportState,
    pixelsPerUnit: number,
    headerHeight: number,
    height: number,
): DepthTick[] => {
    const interval = calculateTickInterval(pixelsPerUnit);
    const visibleDepthFrom = viewport.depthFrom;
    const visibleDepthTo = Math.min(
        viewport.depthTo,
        pixelToDepth(height, viewport, headerHeight),
    );
    const firstTick = Math.ceil(visibleDepthFrom / interval) * interval;
    const ticks: DepthTick[] = [];

    for (let depth = firstTick; depth <= visibleDepthTo; depth += interval) {
        ticks.push({
            depth,
            y: depthToPixel(depth, viewport, headerHeight),
        });
    }

    return ticks;
};

export const valueToPixel = (
    value: number,
    scaleMin: number,
    scaleMax: number,
    trackWidth: number,
    trackX: number,
    scaleType: 'linear' | 'log' = 'linear',
    scaleReversed = false,
): number => {
    if (scaleMax === scaleMin) {
        return trackX;
    }

    let normalizedValue: number;

    if (scaleType === 'log') {
        const safeMin = Math.max(scaleMin, 1e-10);
        const safeMax = Math.max(scaleMax, safeMin * 10);
        const safeValue = Math.max(value, safeMin * 0.001);
        const logMin = Math.log10(safeMin);
        const logMax = Math.log10(safeMax);
        const logValue = Math.log10(safeValue);
        normalizedValue = (logValue - logMin) / (logMax - logMin);
    } else {
        normalizedValue = (value - scaleMin) / (scaleMax - scaleMin);
    }

    if (scaleReversed) {
        normalizedValue = 1 - normalizedValue;
    }

    normalizedValue = Math.max(0, Math.min(1, normalizedValue));
    return trackX + normalizedValue * trackWidth;
};

export const findNearestDepth = (depthArray: number[], targetDepth: number): number => {
    if (depthArray.length === 0) {
        return -1;
    }

    let low = 0;
    let high = depthArray.length - 1;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const midDepth = depthArray[mid];

        if (midDepth === targetDepth) {
            return mid;
        }

        if (midDepth < targetDepth) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    if (low >= depthArray.length) {
        return depthArray.length - 1;
    }
    if (high < 0) {
        return 0;
    }

    return Math.abs(depthArray[low] - targetDepth) < Math.abs(depthArray[high] - targetDepth)
        ? low
        : high;
};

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

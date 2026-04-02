import type { ViewportState } from '../../../stores/canvasStore';
import type { DepthTick } from './depthTick';
import { depthToPixel } from './depthToPixel';
import { pixelToDepth } from './pixelToDepth';
import { calculateTickInterval } from './calculateTickInterval';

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

import type { CrossplotPoint } from '../crossplot/types';
import type { ViewportRange } from './crossplotEngineTypes';
import { CELL_SIZE } from './crossplotEngineTypes';
import { xToPixel, yToPixel } from './crossplotCoordTransform';

export function buildSpatialIndex(
    points: CrossplotPoint[],
    viewport: ViewportRange,
    config: { xLog: boolean; yLog: boolean; xReversed?: boolean; yReversed?: boolean },
    plotBounds: { x: number; y: number; width: number; height: number },
): { gridBuckets: Map<string, number[]>; pointPositions: { x: number; y: number }[] } {
    const gridBuckets = new Map<string, number[]>();
    const pointPositions: { x: number; y: number }[] = [];
    points.forEach((p) => {
        const px = xToPixel(p.x, viewport, config.xLog, config.xReversed ?? false, plotBounds);
        const py = yToPixel(p.y, viewport, config.yLog, config.yReversed ?? false, plotBounds);
        pointPositions.push({ x: px, y: py });
        const key = `${Math.floor(px / CELL_SIZE)}:${Math.floor(py / CELL_SIZE)}`;
        if (!gridBuckets.has(key)) gridBuckets.set(key, []);
        gridBuckets.get(key)!.push(pointPositions.length - 1);
    });
    return { gridBuckets, pointPositions };
}

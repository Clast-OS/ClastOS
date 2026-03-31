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

export function findNearestPoint(
    position: { x: number; y: number },
    gridBuckets: Map<string, number[]>,
    pointPositions: { x: number; y: number }[],
    radius = 12,
): number | null {
    const cx = Math.floor(position.x / CELL_SIZE), cy = Math.floor(position.y / CELL_SIZE);
    let nearest: number | null = null, minDist = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
            gridBuckets.get(`${cx + dx}:${cy + dy}`)?.forEach((idx) => {
                const d = Math.hypot(pointPositions[idx].x - position.x, pointPositions[idx].y - position.y);
                if (d < radius && d < minDist) { minDist = d; nearest = idx; }
            });
        }
    }
    return nearest;
}

export function calculateDistribution(
    points: CrossplotPoint[],
    viewport: ViewportRange,
    config: { datasets: Array<{ wellId: string; visible: boolean }> },
    onDistributionChange?: (stats: { visible: number; filtered: number; outLeft: number; outRight: number; outTop: number; outBottom: number }) => void,
): void {
    if (!onDistributionChange) return;
    const stats = { visible: 0, filtered: 0, outLeft: 0, outRight: 0, outTop: 0, outBottom: 0 };
    const { xMin, xMax, yMin, yMax } = viewport;
    const visible = new Set(config.datasets.filter((d) => d.visible).map((d) => d.wellId));
    points.forEach((p) => {
        if (!visible.has(p.well_id)) return;
        if (!(p as any).passes_filters) { stats.filtered++; return; }
        if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) stats.visible++;
        else { if (p.x < xMin) stats.outLeft++; if (p.x > xMax) stats.outRight++; if (p.y < yMin) stats.outTop++; if (p.y > yMax) stats.outBottom++; }
    });
    onDistributionChange(stats);
}

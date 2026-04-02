import { CELL_SIZE } from './crossplotEngineTypes';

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

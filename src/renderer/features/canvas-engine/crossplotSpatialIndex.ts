import { CELL_SIZE } from './crossplotEngineTypes';

export function buildSpatialIndex(
    pointPositions: { x: number; y: number }[],
): Map<string, number[]> {
    const gridBuckets = new Map<string, number[]>();
    pointPositions.forEach((pos, index) => {
        const cellX = Math.floor(pos.x / CELL_SIZE);
        const cellY = Math.floor(pos.y / CELL_SIZE);
        const key = `${cellX}:${cellY}`;
        if (!gridBuckets.has(key)) gridBuckets.set(key, []);
        gridBuckets.get(key)!.push(index);
    });
    return gridBuckets;
}

export function findNearestPoint(
    position: { x: number; y: number },
    gridBuckets: Map<string, number[]>,
    pointPositions: { x: number; y: number }[],
    radius = 12,
): number | null {
    const cellX = Math.floor(position.x / CELL_SIZE);
    const cellY = Math.floor(position.y / CELL_SIZE);
    let nearestIndex: number | null = null;
    let nearestDistance = Infinity;

    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
            const key = `${cellX + dx}:${cellY + dy}`;
            const indices = gridBuckets.get(key);
            if (!indices) continue;
            indices.forEach(index => {
                const point = pointPositions[index];
                const dist = Math.hypot(point.x - position.x, point.y - position.y);
                if (dist < radius && dist < nearestDistance) {
                    nearestDistance = dist;
                    nearestIndex = index;
                }
            });
        }
    }
    return nearestIndex;
}

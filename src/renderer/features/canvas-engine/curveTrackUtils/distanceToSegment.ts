import type { Point } from './point';

export const distanceToSegment = (point: Point, start: Point, end: Point): number => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;

    if (dx === 0 && dy === 0) {
        return Math.hypot(point.x - start.x, point.y - start.y);
    }

    const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)));
    const projectionX = start.x + t * dx;
    const projectionY = start.y + t * dy;

    return Math.hypot(point.x - projectionX, point.y - projectionY);
};

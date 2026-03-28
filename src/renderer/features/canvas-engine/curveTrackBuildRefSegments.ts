import type { RefSegment } from './curveTrackTypes';
import type { Point } from './curveTrackUtils';

export function buildRefSegments(points: Point[], boundaryX: number): RefSegment[] {
    const segments: RefSegment[] = [];
    let current: RefSegment | null = null;
    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const isPositive = pt.x >= boundaryX;
        if (current === null) { current = { pts: [{ ...pt }], positive: isPositive }; continue; }
        const prevPt = points[i - 1];
        const prevDiff = prevPt.x - boundaryX;
        const diff = pt.x - boundaryX;
        if ((prevDiff >= 0) !== (diff >= 0) && Math.abs(prevDiff - diff) > 0.001) {
            const t = prevDiff / (prevDiff - diff);
            const crossY = prevPt.y + t * (pt.y - prevPt.y);
            current.pts.push({ x: boundaryX, y: crossY });
            segments.push(current);
            current = { pts: [{ x: boundaryX, y: crossY }, { ...pt }], positive: isPositive };
        } else {
            current.pts.push({ ...pt });
        }
    }
    if (current && current.pts.length >= 2) segments.push(current);
    return segments;
}

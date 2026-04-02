import type { CrossplotPoint } from '../crossplot/types';
import { isPointInPolygon } from './crossplotUtils';

export function applyPolygonSelection(
    vertices: { x: number; y: number }[], pointPositions: { x: number; y: number }[],
    points: CrossplotPoint[], selectedDepths: Set<string>, selectionAction: 'add' | 'remove',
): void {
    if (vertices.length < 3) return;
    const ids: string[] = [];
    pointPositions.forEach((pos, i) => {
        if (isPointInPolygon(pos, vertices)) ids.push(`${points[i].well_id}|${points[i].depth}`);
    });
    if (ids.length > 0) {
        if (selectionAction === 'remove') ids.forEach((id) => selectedDepths.delete(id));
        else ids.forEach((id) => selectedDepths.add(id));
    }
}

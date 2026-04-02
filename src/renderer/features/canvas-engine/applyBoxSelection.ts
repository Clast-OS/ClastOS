import type { CrossplotPoint } from '../crossplot/types';

export function applyBoxSelection(
    start: { x: number; y: number }, end: { x: number; y: number },
    pointPositions: { x: number; y: number }[], points: CrossplotPoint[],
    selectedDepths: Set<string>, selectionAction: 'add' | 'remove',
): void {
    const left = Math.min(start.x, end.x), top = Math.min(start.y, end.y);
    const right = Math.max(start.x, end.x), bottom = Math.max(start.y, end.y);
    const ids: string[] = [];
    pointPositions.forEach((pos, i) => {
        if (pos.x >= left && pos.x <= right && pos.y >= top && pos.y <= bottom)
            ids.push(`${points[i].well_id}|${points[i].depth}`);
    });
    if (selectionAction === 'remove') ids.forEach((id) => selectedDepths.delete(id));
    else ids.forEach((id) => selectedDepths.add(id));
}

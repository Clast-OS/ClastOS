import type { CrossplotPoint } from '../crossplot/types';

export function applyBrushSelection(
    pos: { x: number; y: number }, radius: number,
    pointPositions: { x: number; y: number }[], points: CrossplotPoint[],
    selectedDepths: Set<string>, selectionAction: 'add' | 'remove',
): boolean {
    const ids: string[] = [];
    pointPositions.forEach((pp, i) => {
        if (Math.hypot(pp.x - pos.x, pp.y - pos.y) <= radius)
            ids.push(`${points[i].well_id}|${points[i].depth}`);
    });
    if (ids.length === 0) return false;
    if (selectionAction === 'remove') ids.forEach((id) => selectedDepths.delete(id));
    else ids.forEach((id) => selectedDepths.add(id));
    return true;
}
